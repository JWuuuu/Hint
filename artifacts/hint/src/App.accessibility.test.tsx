// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { LANGUAGE_OPTIONS, LanguageProvider, TRANSLATIONS } from "./lib/i18n";
import { MotionPolicyProvider } from "./lib/motionPolicy";
import { getAnonId } from "./lib/identity";
import { AskHint } from "./modules/ask/AskHint";
import { DailyPullView } from "./modules/features/DailyPullView";
import { MeView } from "./modules/me/MeView";
import { ME_COPY } from "./modules/me/meCopy";
import { ReadingsView } from "./modules/readings/ReadingsView";
import { HISTORY_COPY } from "./modules/readings/historyCopy";
import { saveLocalTarotReading } from "./modules/readings/localTarotReadings";
import { TarotRoomFlow } from "./modules/tarot/components/TarotRoomFlow";
import { ReadingReveal } from "./modules/tarot/components/ReadingReveal";
import { TarotHintReadingChat } from "./modules/tarot/components/TarotHintReadingChat";
import { cardBackLabel } from "./modules/tarot/logic/cardBackLabels";
import { TAROT_CARD_BACK_CHOICES } from "./modules/tarot/logic/cardBacks";
import { createHiddenDeck } from "./modules/tarot/logic/createHiddenDeck";
import { saveActiveTarotSession } from "./modules/tarot/logic/activeTarotSession";
import { receiptCardName, receiptPosition } from "./modules/tarot/logic/receiptCopy";
import { SPREAD_CHOICES } from "./modules/hold/useHoldFlow";

vi.mock("./lib/useProfile", () => ({ useProfile: () => ({ profile: null }) }));
vi.mock("./lib/useDailyTarotDay", () => ({ useDailyTarotDay: () => "2026-12-11" }));
vi.mock("./lib/useReadingDays", () => ({ useReadingDays: () => ({ data: [] }) }));
vi.mock("./modules/readings/useReadingsHistory", () => ({ useReadingsHistory: () => ({ data: [] }) }));
vi.mock("./lib/dailyRestore", async importOriginal => ({
  ...await importOriginal<typeof import("./lib/dailyRestore")>(),
  watchDailyCard: (ready: (card: unknown) => void) => {
    ready({ dailyKey: "2026-12-11", openedAt: null });
    return () => {};
  },
}));
vi.mock("@workspace/api-client-react", async importOriginal => ({
  ...await importOriginal<typeof import("@workspace/api-client-react")>(),
  useGetOrCreateDailyPull: () => ({ mutate: vi.fn() }),
}));
vi.mock("./lib/speechRecognition", async importOriginal => ({
  ...await importOriginal<typeof import("./lib/speechRecognition")>(),
  startHintSpeechRecognition: async (options: { onStart?: () => void }) => {
    options.onStart?.();
    return { stop: vi.fn(async () => {}), cancel: vi.fn(async () => {}) };
  },
}));

const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
const spread = SPREAD_CHOICES.find(item => item.id === "single")!;
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  localStorage.setItem("hint_anon_id", getAnonId());
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("reduced-motion"), addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal("IntersectionObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({}, { status: 503 })));
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  vi.stubGlobal("scrollTo", vi.fn());
  Element.prototype.scrollTo = vi.fn();
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  cleanup();
  client.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

function mount(path: string, page: ReactNode) {
  history.replaceState({}, "", path);
  return render(<QueryClientProvider client={client}><LanguageProvider>
    <MotionPolicyProvider>{page}</MotionPolicyProvider>
  </LanguageProvider></QueryClientProvider>);
}

function checkNames() {
  for (const role of ["button", "link", "textbox", "combobox", "switch", "checkbox"]) {
    expect(screen.queryAllByRole(role, { name: "" }), role).toHaveLength(0);
  }
}

for (const { code } of LANGUAGE_OPTIONS) {
  const labels = TRANSLATIONS[code];
  it(code + " gives Daily dates their full names and labels the note", async () => {
    localStorage.setItem("hint-language", code);
    mount("/app/daily", <DailyPullView />);
    const date = new Date("2026-12-11T12:00:00");
    const fullDate = date.toLocaleDateString(code, { dateStyle: "full" });
    expect(await screen.findByRole("textbox", { name: labels["dailyPull.noteTitle"] })).toBeTruthy();
    checkNames();
    fireEvent.click(screen.getByRole("button", { name: labels["dailyPull.calendarTitle"] }));
    const calendar = screen.getByRole("dialog", { name: labels["dailyPull.calendarTitle"] });
    expect(within(calendar).getByRole("button", { name: fullDate, pressed: true })).toBeTruthy();
    checkNames();
  });

  it(code + " names History filters, Profile and Settings", () => {
    localStorage.setItem("hint-language", code);
    const historyPage = mount("/app/readings", <ReadingsView />);
    expect(screen.getByRole("group", { name: HISTORY_COPY[code].filter })).toBeTruthy();
    checkNames();
    historyPage.unmount();
    const profile = mount("/app/profile", <MeView />);
    expect(screen.getByRole("link", { name: ME_COPY[code].settings })).toBeTruthy();
    expect(screen.getByRole("button", { name: ME_COPY[code].changePicture })).toBeTruthy();
    checkNames();
    profile.unmount();
    mount("/app/profile/settings", <MeView section="settings" />);
    expect(screen.getByRole("button", { name: labels["language.switchAria"] })).toBeTruthy();
    expect(screen.getAllByRole("switch").length).toBeGreaterThan(0);
    checkNames();
  });

  it(code + " keeps Ask, dictation and the voice conversation distinct", async () => {
    localStorage.setItem("hint-language", code);
    mount("/app/ask", <AskHint />);
    const field = screen.getByRole("textbox", { name: labels["module.ask.title"] });
    const mic = screen.getByRole("button", { name: labels["tarot.voice.start"] });
    expect(field.compareDocumentPosition(mic) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.change(field, { target: { value: "A question" } });
    expect(screen.getByRole("button", { name: labels["common.send"] })).toBeTruthy();
    fireEvent.change(field, { target: { value: "" } });
    checkNames();
    fireEvent.click(screen.getByRole("button", { name: labels["tarot.chatVoice.open"] }));
    const voice = within(await screen.findByRole("dialog"));
    for (const key of ["close", "end", "showTranscript", "pause", "send"]) {
      expect(await voice.findByRole("button", { name: labels["tarot.chatVoice." + key] })).toBeTruthy();
    }
    checkNames();
    fireEvent.click(voice.getByRole("button", { name: labels["tarot.chatVoice.end"] }));
    fireEvent.click(mic);
    expect(await screen.findByRole("button", { name: labels["tarot.voice.cancel"] })).toBeTruthy();
    expect(screen.getByRole("button", { name: labels["tarot.voice.confirm"] })).toBeTruthy();
  });

  it(code + " labels Tarot setup and keeps the two activations for a draw", async () => {
    localStorage.setItem("hint-language", code);
    const setup = mount("/app/tarot", <TarotRoomFlow />);
    expect(screen.getByRole("textbox", { name: labels["tarot.start.questionLabel"] })).toBeTruthy();
    const voice = screen.getByRole("button", { name: labels["tarot.flow.question.voiceInput"] });
    checkNames();
    fireEvent.click(voice);
    const panel = await screen.findByRole("dialog", { name: labels["tarot.flow.question.voiceInput"] });
    expect(document.activeElement).toBe(panel);
    expect(voice.closest("[inert]")).toBeTruthy();
    fireEvent.click(within(panel).getByRole("button", { name: labels["tarot.flow.question.cancel"] }));
    expect(document.activeElement).toBe(voice);
    setup.unmount();
    const deck = createHiddenDeck();
    saveActiveTarotSession({ phase: "pick", question: "A question", spreadId: "single", focusLabel: "Signal",
      design: { id: "sea", label: "Sea", mood: "Fixture", deckStyleId: "rose", backStyle: "rose",
        cardBackId: "01_Final_Eight_Set/02_Moon_Tide_Lavender_Gold.png", cardArtId: "hint-classic",
        backgroundId: "sea", background: "#fff", glow: "#fff" },
      selectedCards: [], revealedIds: [], deck });
    mount("/app/tarot", <TarotRoomFlow />);
    const wheel = await screen.findByRole("group", { name: labels["tarot.flow.pick.wheelAria"] });
    const card = within(wheel).getAllByRole("button")[0]!;
    const number = card.textContent!.trim();
    expect(card.getAttribute("aria-label")).toBe(labels["tarot.flow.pick.liftCard"].replace("{number}", number));
    fireEvent.click(card, { detail: 1 });
    expect(card.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(card, { detail: 0 });
    expect(card.getAttribute("aria-label")).toBe(labels["tarot.flow.pick.confirmCard"].replace("{number}", number));
    fireEvent.click(card, { detail: 0 });
    expect(await screen.findByRole("button", { name: labels["tarot.flow.pick.reveal"] })).toBeTruthy();
    checkNames();
  });

  it(code + " distinguishes the selectable card backs in Tarot settings", async () => {
    localStorage.setItem("hint-language", code);
    mount("/app/tarot?setup=1", <TarotRoomFlow />);
    const backTab = await screen.findByRole("button", { name: name => name.startsWith(labels["tarot.flow.design.back"] + ",") });
    fireEvent.click(backTab);
    const backs = screen.getAllByTestId(/^tarot-card-back-/);
    expect(backs.length).toBeGreaterThan(1);
    const names = TAROT_CARD_BACK_CHOICES.map(back => cardBackLabel(back, code));
    for (const back of backs) {
      expect(names.some(name => back.getAttribute("aria-label")?.startsWith(name))).toBe(true);
    }
    checkNames();
  });

  it(code + " hides the face until reveal and names the reading actions", async () => {
    localStorage.setItem("hint-language", code);
    const card = createHiddenDeck()[0]!;
    const position = receiptPosition(spread.id, 0, code);
    const name = receiptCardName(card.cardId, 0, code);
    const orientation = labels["tarot.flow.chat." + card.orientation];
    const onReveal = vi.fn();
    const reveal = (ids: string[]) => <ReadingReveal selectedCards={[card]} revealedIds={ids} spread={spread}
      onReveal={onReveal} onRestart={vi.fn()} />;
    const sealed = mount("/app/tarot", reveal([]));
    const turn = await screen.findByRole("button", { name: labels["tarot.flow.reveal.faceDown"].replace("{position}", position) });
    expect(turn.getAttribute("aria-label")).not.toContain(name);
    fireEvent.click(turn);
    expect(onReveal).toHaveBeenCalledExactlyOnceWith(card.visualId);
    sealed.unmount();
    const opened = mount("/app/tarot", reveal([card.visualId]));
    expect(screen.getByRole("img", { name: [position, name, orientation].join(", ") })).toBeTruthy();
    expect(screen.getByRole("button", { name: labels["tarot.flow.reveal.read"] })).toBeTruthy();
    opened.unmount();
    const { reading } = saveLocalTarotReading({ spreadType: "single", spreadLabel: spread.label, question: "A question",
      shortAnswer: "A letter", questionMeaning: "An answer", cardMeanings: ["Meaning"],
      cards: [{ ...card, positionLabel: position, keywords: [] }] });
    mount("/app/tarot", <TarotHintReadingChat selectedCards={[card]} spread={spread}
      question={reading.question} archivedReading={reading} archiveOnOpen={false} onBack={vi.fn()} />);
    expect(screen.getByRole("button", { name: labels["tarot.flow.chat.readingOptions"] })).toBeTruthy();
    expect(screen.getByRole("textbox", { name: labels["tarot.flow.chat.placeholder"] })).toBeTruthy();
    expect(screen.getByRole("button", { name: labels["tarot.flow.chat.previewCardAria"]
      .replace("{position}", position).replace("{card}", name).replace("{orientation}", orientation) })).toBeTruthy();
    checkNames();
  });
}
