// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { LanguageProvider, TRANSLATIONS } from "./lib/i18n";
import { getAnonId } from "./lib/identity";
import { MotionPolicyProvider } from "./lib/motionPolicy";
import { observePadLayout } from "./lib/mobile/padLayout";
import { ProductRouter } from "./product/ProductRouter";
import { HintGuideProvider } from "./components/mascot/HintGuide";
import { SPREAD_CHOICES } from "./modules/hold/useHoldFlow";
import { saveLocalTarotReading } from "./modules/readings/localTarotReadings";
import { saveActiveTarotSession } from "./modules/tarot/logic/activeTarotSession";
import { ORIGINAL_TAROT_CARD_BACK_ID } from "./modules/tarot/logic/cardBacks";
import { TarotRoomFlow } from "./modules/tarot/components/TarotRoomFlow";
import { createHiddenDeck } from "./modules/tarot/logic/createHiddenDeck";
import { spreadCardWidth, TarotHintReadingChat } from "./modules/tarot/components/TarotHintReadingChat";

vi.mock("./lib/useProfile", () => ({ useProfile: () => ({ profile: null }) }));
vi.mock("./modules/readings/useReadingsHistory", () => ({
  useReadingsHistory: () => ({ data: [
    { id: "yesterday", spreadType: "daily-pull", cardName: "The Sun", whisper: "Yesterday's letter", createdAt: "2026-12-11T10:00:00Z" },
    { id: "today", spreadType: "daily-pull", cardName: "The Star", whisper: "Today's letter", createdAt: "2026-12-12T10:00:00Z" },
  ] }),
}));

const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
let width: number;
let breakpoint: EventTarget;
let stop: (() => void) | undefined;
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  localStorage.setItem("hint_anon_id", getAnonId());
  localStorage.setItem("hint-language", "en");
  width = 834;
  breakpoint = new EventTarget();
  vi.stubGlobal("matchMedia", (query: string) => ({
    get matches() { return query === "(min-width: 720px)" ? width >= 720 : query.includes("reduced-motion"); },
    addEventListener: breakpoint.addEventListener.bind(breakpoint),
    removeEventListener: breakpoint.removeEventListener.bind(breakpoint),
  }));
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal("IntersectionObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({}, { status: 503 })));
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  Element.prototype.scrollTo = vi.fn();
  Element.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal("scrollTo", vi.fn());
});

afterEach(() => {
  cleanup();
  stop?.();
  stop = undefined;
  delete document.documentElement.dataset.hintIpad;
  client.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function regular(value: boolean) {
  act(() => { window.dispatchEvent(new CustomEvent("hint:ipad-width", { detail: value })); });
}

function iPad() {
  const postMessage = vi.fn(() => regular(true));
  vi.stubGlobal("webkit", { messageHandlers: { hintPadLayout: { postMessage } } });
  stop = observePadLayout();
  expect(postMessage).toHaveBeenCalledWith("current");
}

function mount(path: string, content = <ProductRouter />) {
  history.replaceState({}, "", path);
  return render(<QueryClientProvider client={client}><LanguageProvider>
    <MotionPolicyProvider>{content}</MotionPolicyProvider>
  </LanguageProvider></QueryClientProvider>);
}

it.each([375, 440, 956])("keeps the iPhone's one-screen navigation at %i pt, even in landscape", async size => {
  width = size;
  // UIKit never registers the iPad handler on an iPhone.
  expect(observePadLayout()).toBeUndefined();
  regular(true);
  expect(document.documentElement.dataset.hintIpad).toBeUndefined();
  const list = mount("/app/readings");
  const latest = await screen.findByText("Today's letter");
  expect(latest.closest("a")?.getAttribute("href")).toBe("/app/readings/today");
  expect(document.querySelector(".hr-detail")).toBeNull();
  fireEvent.click(latest);
  expect(await screen.findByText("Today's letter", { selector: ".hr-answer" })).toBeTruthy();
  expect(document.querySelector(".hr-entry")).toBeNull();
  list.unmount();
  mount("/app/profile");
  expect(await screen.findByTestId("link-open-settings")).toBeTruthy();
  expect(document.querySelector(".ipad-preferences, .me-footer")).toBeNull();
});

it("retains the selected letter on resize and keeps the list mounted between selections", async () => {
  iPad();
  mount("/app/readings");
  const first = await screen.findByText("Today's letter", { selector: ".hr-answer" });
  expect(first.closest(".ipad-letter")).toBeTruthy();
  const previous = screen.getByText("Yesterday's letter");
  fireEvent.click(previous);
  expect(await screen.findByText("Yesterday's letter", { selector: ".hr-answer" })).toBeTruthy();
  expect(previous.isConnected).toBe(true);
  expect(previous.closest("a")?.getAttribute("aria-current")).toBe("page");
  regular(false);
  expect(document.querySelector(".ipad-history")).toBeNull();
  expect(await screen.findByText("Yesterday's letter", { selector: ".hr-answer" })).toBeTruthy();
  regular(true);
  expect(await screen.findByText("Yesterday's letter", { selector: ".ipad-letter .hr-answer" })).toBeTruthy();
});

it("moves Profile and Settings into a list beside the active detail as the window widens", async () => {
  width = 680;
  iPad();
  mount("/app/profile/settings");
  await screen.findByTestId("button-open-storage");
  expect(document.querySelector(".ipad-preferences")).toBeNull();
  act(() => { width = 720; breakpoint.dispatchEvent(new Event("change")); });
  expect(document.querySelector(".ipad-preferences [aria-current]")?.getAttribute("href")).toBe("/app/profile/settings");
  fireEvent.click(screen.getByTestId("button-open-storage"));
  expect(document.querySelector("#me-storage-heading")).toBeTruthy();
  expect(screen.getByTestId("button-open-storage").closest(".ipad-preferences")).toBeTruthy();
});

it("keeps an unsaved profile edit while resizing across both pane breakpoints", async () => {
  iPad();
  mount("/app/profile");
  fireEvent.click(await screen.findByTestId("button-edit-profile"));
  const name = await screen.findByTestId("input-name");
  fireEvent.change(name, { target: { value: "Sky" } });

  for (const size of [682, 375, 790]) {
    act(() => { width = size; breakpoint.dispatchEvent(new Event("change")); });
    regular(size !== 375);
    expect(!!document.querySelector(".ipad-preferences")).toBe(size >= 720);
    expect(screen.getByDisplayValue("Sky")).toBe(name);
  }
});

it("moves the same Tarot cards beside the text without resetting the conversation or duplicating controls", () => {
  iPad();
  const spread = SPREAD_CHOICES.find(item => item.id === "three")!;
  const cards = createHiddenDeck().slice(0, 3);
  const { reading } = saveLocalTarotReading({ spreadType: spread.id, spreadLabel: spread.label, question: "A question",
    shortAnswer: "A letter", questionMeaning: "An answer", cardMeanings: ["First", "Next", "Last"],
    cards: cards.map((card, index) => ({ ...card, positionLabel: spread.positionLabels[index]!, keywords: [] })) });
  mount("/app/tarot", <TarotHintReadingChat selectedCards={cards} spread={spread} question={reading.question}
    archivedReading={reading} archiveOnOpen={false} onBack={vi.fn()} />);
  const input = screen.getByRole("textbox", { name: TRANSLATIONS.en["tarot.flow.chat.placeholder"] });
  fireEvent.change(input, { target: { value: "My follow-up" } });
  const board = screen.getByRole("complementary", { name: TRANSLATIONS.en["tarot.flow.chat.cards"] });
  expect(within(board).getAllByRole("button")).toHaveLength(3);
  expect(document.querySelectorAll('[id^="tarot-card-meaning-"] button')).toHaveLength(0);
  regular(false);
  expect(board.isConnected).toBe(false);
  expect(document.querySelectorAll('[id^="tarot-card-meaning-"] button')).toHaveLength(3);
  expect(screen.getByDisplayValue("My follow-up")).toBe(input);
});

it.each(SPREAD_CHOICES)("keeps the $id reading within the board at its original coordinates", ({ layout }) => {
  const w = spreadCardWidth(layout);
  const h = w * 1.6;
  expect(w).toBeGreaterThan(0);
  for (const point of layout) {
    expect(Math.min(point.x, 100 - point.x)).toBeGreaterThanOrEqual(w / 2);
    expect(Math.min(point.y, 100 - point.y)).toBeGreaterThanOrEqual(h / 2);
    for (const other of layout) {
      if (point.n === other.n) continue;
      expect(Math.abs(point.x - other.x) >= w || Math.abs(point.y - other.y) >= h).toBe(true);
    }
  }
});

function restoreDraw(phase: "pick" | "reveal") {
  const deck = createHiddenDeck();
  const selectedCards = phase === "pick" ? [] : deck.slice(0, 3);
  saveActiveTarotSession({
    phase, question: "Where should I start?", spreadId: "three", focusLabel: "Three cards",
    design: {
      id: "sea", label: "Deep Sea", mood: "Quiet", deckStyleId: "rose", backStyle: "rose",
      backgroundId: "sea", cardArtId: "hint-classic", cardBackId: ORIGINAL_TAROT_CARD_BACK_ID,
      background: "", glow: "",
    },
    deck, selectedCards, revealedIds: selectedCards.map(card => card.visualId),
  });
  mount("/app/tarot", <HintGuideProvider enabled><TarotRoomFlow /></HintGuideProvider>);
}

it("fits the wheel to its actual iPad stage, then restores the compact width on resize", () => {
  iPad();
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    if (this.hasAttribute("data-deck-size")) return new DOMRect(500, 92, 680, 728);
    if (this.hasAttribute("data-pick-stage")) return new DOMRect(0, 92, 1180, 728);
    return new DOMRect();
  });
  restoreDraw("pick");
  const wheel = screen.getByTestId("tarot-pick-stage").querySelector<HTMLElement>("[data-deck-size]")!;
  const circle = wheel.firstElementChild as HTMLElement;
  const center = () => parseFloat(circle.style.left) + parseFloat(circle.style.width) / 2;
  // Leave room at the wheel's right end for the upright card and its lift.
  expect(center()).toBeGreaterThan(600);
  expect(center()).toBeLessThan(680 - 42);
  expect(screen.getByTestId("tarot-pick-tray").dataset.slotCount).toBe("3");
  const cards = () => Array.from(wheel.querySelectorAll<HTMLButtonElement>("[data-visual-id]"));
  expect(cards().map(card => card.textContent)).toEqual(Array.from({ length: 19 }, (_, i) => String(i + 1)));
  for (const edge of [cards()[0]!, cards().at(-1)!]) {
    fireEvent.click(edge, { detail: 0 });
    expect(edge.getAttribute("aria-pressed")).toBe("true");
    expect(wheel.dataset.deckSize).toBe("78");
  }
  const seen = new Set<string>();
  for (let i = 0; i < 8; i++) {
    for (const card of cards()) seen.add(card.dataset.visualId!);
    fireEvent.wheel(wheel, { deltaY: 500 });
  }
  expect(seen.size).toBe(78);
  regular(false);
  expect(center()).toBeCloseTo(440);
  expect(wheel.dataset.deckSize).toBe("78");
});

it("keeps the reveal title, Hint and all three cards in the clipped iPad viewport", () => {
  iPad();
  restoreDraw("reveal");
  const title = screen.getByRole("heading", { level: 1 });
  const viewport = title.closest("[data-guide-fade]")!;
  expect(viewport.querySelector("[data-hint-guide-slot]")).toBeTruthy();
  expect(viewport.querySelectorAll(".tarot-reveal-face")).toHaveLength(3);
  expect(viewport.contains(document.querySelector("[data-tarot-navigation]"))).toBe(false);
  regular(false);
  expect(title.isConnected).toBe(true);
  expect(title.closest("[data-guide-fade]")).toBeNull();
  expect(document.querySelector(".tarot-reveal-face, .tarot-reveal-guide")).toBeNull();
});
