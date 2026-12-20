/** @vitest-environment jsdom */

import { stubCurrentApi } from "../../../test/currentApi";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { ReactNode } from "react";
import { Router, Route, Switch } from "wouter";
import { RoomVisitBoundary, guardRoomNavigation } from "../../../components/app/RoomVisitBoundary";
import { AskHint } from "../../ask/AskHint";
import { saveAskConversation } from "../../ask/askHistory";
import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HintGuideProvider } from "../../../components/mascot/HintGuide";
import { MotionPolicyProvider } from "../../../lib/motionPolicy";
import { TAROT_CARD_BACK_CHOICES } from "../logic/cardBacks";
import { getDailyPullById } from "../../home/data/dailyPulls";
import { LanguageProvider, TRANSLATIONS } from "../../../lib/i18n";
import { HINT_PREFERENCES_STORAGE_KEY } from "../../../lib/preferences";
import * as speechPlayback from "../logic/useTarotSpeechPlayback";
import * as speech from "../../../lib/speechRecognition";
import * as feedback from "../../../lib/feedback";
import type { SpreadChoice } from "../../hold/useHoldFlow";
import {
  getLocalTarotReading,
  listLocalTarotReadings,
  saveLocalTarotReading,
  type LocalTarotRoomDesign,
} from "../../readings/localTarotReadings";
import { createHiddenDeck } from "../logic/createHiddenDeck";
import { clearActiveTarotSession, loadActiveTarotSession, saveActiveTarotSession } from "../logic/activeTarotSession";
import { markRoomVisitClosed, markRoomVisitStarted } from "../../../components/app/roomVisits";
import { getAnonId } from "../../../lib/identity";
import { buildTarotReceiptModel } from "../logic/shareReceipt";
import * as receiptSharing from "../logic/shareReceipt";
import { TarotHintReadingChat } from "./TarotHintReadingChat";
import { TarotRoomFlow } from "./TarotRoomFlow";
import { ReadingReveal } from "./ReadingReveal";
import { getTarotCardImage } from "../logic/cardImageMap";
import { loadSavedTarotRoomSetup, ROOM_PRESETS, SPREAD_CHOICES } from "../../hold/useHoldFlow";

const nativeLifecycle = vi.hoisted(() => ({
  listeners: new Set<(active: boolean) => void>(),
  listener: null as ((isActive: boolean) => void) | null,
  remove: vi.fn(async () => undefined),
}));

vi.mock("../../../lib/mobile/appLifecycle", () => ({
  addNativeAppStateListener: vi.fn(
    async (listener: (isActive: boolean) => void) => {
      nativeLifecycle.listeners.add(listener);
      nativeLifecycle.listener = active => nativeLifecycle.listeners.forEach(callback => callback(active));
      return async () => { nativeLifecycle.listeners.delete(listener); await nativeLifecycle.remove(); };
    },
  ),
}));

const ORIGINAL_SKY_BACK =
  "01_Final_Eight_Set/02_Moon_Tide_Lavender_Gold.png" as const;

const SINGLE_SPREAD: SpreadChoice = {
  id: "single",
  label: "One card",
  description: "One clear signal.",
  positions: "Signal",
  cardCount: 1,
  bestFor: "A focused question",
  positionLabels: ["Signal"],
  layout: [{ n: 1, x: 50, y: 50 }],
};

const ROOM_DESIGN: LocalTarotRoomDesign = {
  backgroundId: "sea",
  cardArtId: "hint-classic",
  cardBackId: ORIGINAL_SKY_BACK,
  backStyle: "rose",
};

function renderWithProviders(children: ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <LanguageProvider><MotionPolicyProvider>{children}</MotionPolicyProvider></LanguageProvider>
    </QueryClientProvider>,
  );
}

async function openReadingMenu() {
  const trigger = screen.getByRole("button", { name: "Reading options" });
  if (trigger.getAttribute("aria-expanded") !== "true") await userEvent.setup().click(trigger);
}

async function chooseReadingOption(name: string) {
  await openReadingMenu();
  await userEvent.setup().click(await screen.findByRole("menuitem", { name }));
  if (name === "Receive") await screen.findByRole("dialog", { name: "A letter to keep" });
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function interruptTarotStorage() {
  const state = { failing: true };
  const original = Storage.prototype.setItem;
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key, value) {
    if (state.failing && key === "hint_local_tarot_readings_v1") {
      throw new DOMException("Storage full", "QuotaExceededError");
    }
    original.call(this, key, value);
  });
  return state;
}

beforeEach(() => {
  vi.spyOn(receiptSharing, "createTarotReceiptBlob").mockResolvedValue(new Blob(["fixture receipt"], { type: "image/png" }));
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    font: "", measureText: (text: string) => ({ width: text.length * 10 }),
  } as unknown as CanvasRenderingContext2D);
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: vi.fn(() => "blob:receipt-fixture") });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: vi.fn() });
  nativeLifecycle.listener = null;
  nativeLifecycle.listeners.clear();
  nativeLifecycle.remove.mockClear();
  localStorage.clear();
  sessionStorage.clear();
  // A test reset keeps this module instance's fictional identity; deleting the
  // owner underneath a mounted identity is now correctly treated as a switch.
  localStorage.setItem("hint_anon_id", getAnonId());
  clearActiveTarotSession();
  window.history.replaceState({}, "", "/app/tarot?hintPreview=embedded");
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    value: "visible",
  });
  localStorage.setItem(
    HINT_PREFERENCES_STORAGE_KEY,
    JSON.stringify({ reduceMotion: true, soundAndHaptics: false }),
  );
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query.includes("prefers-reduced-motion"),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
  Object.defineProperty(HTMLElement.prototype, "scrollTo", {
    configurable: true,
    value: vi.fn(),
  });
  vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
  Object.defineProperty(Element.prototype, "scrollIntoView", {
    configurable: true,
    value: vi.fn(),
  });
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("bringing a saved question from Ask to Tarot", () => {
  // Room markers also live in memory, so clearing sessionStorage alone cannot reset them.
  afterEach(() => {
    markRoomVisitStarted("ask");
    markRoomVisitStarted("tarot");
  });

  function openAsk(firstQuestion = "Should I move?") {
    markRoomVisitStarted("ask");
    markRoomVisitStarted("tarot");
    const createdAt = new Date().toISOString();
    saveAskConversation({
      id: "conversation", anonId: getAnonId(), createdAt, updatedAt: createdAt,
      messages: [
        { id: "first", role: "user", content: firstQuestion, createdAt },
        { id: "reply", role: "assistant", content: "What matters most?", createdAt },
        { id: "second", role: "user", content: "What should I study next?", createdAt },
      ],
    });
    window.history.replaceState({}, "", "/app/ask");
    renderWithProviders(<Router aroundNav={guardRoomNavigation}><RoomVisitBoundary>
      <Switch>
        <Route path="/app/ask"><AskHint /></Route>
        <Route path="/app/tarot"><TarotRoomFlow /></Route>
      </Switch>
    </RoomVisitBoundary></Router>);
    return screen.getAllByRole("button", { name: "Use this question in Tarot" });
  }

  it("lets the reader cancel, then edit just the selected question without sending it", async () => {
    const send = vi.fn();
    stubCurrentApi(send);
    const questions = openAsk();
    expect(questions).toHaveLength(2);
    const draft = screen.getByRole("textbox");
    fireEvent.change(draft, { target: { value: "Keep this thought" } });
    fireEvent.click(questions[1]!);
    fireEvent.click(await screen.findByRole("button", { name: "Stay here" }));
    expect(window.location.pathname).toBe("/app/ask");
    expect(loadActiveTarotSession()).toBeNull();
    expect(screen.getByDisplayValue("Keep this thought")).toBeTruthy();
    fireEvent.change(draft, { target: { value: "" } });
    fireEvent.click(questions[0]!);
    const field = await screen.findByDisplayValue("Should I move?");
    expect(window.location.pathname + window.location.search).toBe("/app/tarot");
    expect(window.history.state).toEqual({});
    fireEvent.change(field, { target: { value: "Where should I move?" } });
    expect(loadActiveTarotSession()).toMatchObject({ phase: "question", question: "Where should I move?" });
    expect(send).not.toHaveBeenCalled();
  });

  it("keeps an overlong Ask question editable until it fits the Tarot limit", async () => {
    const longQuestion = "A".repeat(1001);
    fireEvent.click(openAsk(longQuestion)[0]!);
    const field = await screen.findByDisplayValue(longQuestion);
    expect(screen.getByText(/Shorten your question/)).toBeTruthy();
    const next = screen.getByRole("button", { name: "Next" }) as HTMLButtonElement;
    expect(next.disabled).toBe(true);
    fireEvent.change(field, { target: { value: longQuestion.slice(1) } });
    expect(next.disabled).toBe(false);
  });

  function startReading() {
    markRoomVisitStarted("tarot");
    const deck = createHiddenDeck();
    const card = deck[0]!;
    saveActiveTarotSession({
      phase: "reading", question: "What is opening now?", spreadId: "single", focusLabel: "One card",
      design: { ...ROOM_DESIGN, id: "rose", label: "Rose", mood: "quiet", deckStyleId: "rose", background: "sea", glow: "#fff" },
      selectedCards: [card], revealedIds: [card.visualId], deck,
    });
    return renderWithProviders(<Router aroundNav={guardRoomNavigation}><RoomVisitBoundary>
      <Route path="/app/tarot"><TarotRoomFlow /></Route>
    </RoomVisitBoundary></Router>);
  }

  it("protects the pending answer, then opens Home directly once the answer is saved", async () => {
    let finish!: (response: Response) => void;
    const answer = new Promise<Response>(resolve => { finish = resolve; });
    stubCurrentApi(() => answer);
    startReading();
    const home = await screen.findByRole("button", { name: "Return home" });
    expect(listLocalTarotReadings()[0]?.interpretationStatus).toBe("pending");
    fireEvent.click(home);
    fireEvent.click(await screen.findByRole("button", { name: "Stay here" }));
    expect(window.location.pathname).toBe("/app/tarot");
    finish(jsonResponse({}, 503));
    await waitFor(() => expect(listLocalTarotReadings()[0]?.interpretationStatus).toBe("local"));
    fireEvent.click(home);
    expect(window.location.pathname).toBe("/app");
    expect(listLocalTarotReadings()).toHaveLength(1);
  });

  it("keeps the exit warning if saving fails and clears it after retry", async () => {
    const storage = interruptTarotStorage();
    stubCurrentApi(async () => jsonResponse({}, 503));
    startReading();
    await screen.findByRole("button", { name: "Refresh the interpretation" });
    const home = screen.getByRole("button", { name: "Return home" });
    fireEvent.click(home);
    fireEvent.click(await screen.findByRole("button", { name: "Stay here" }));
    expect(listLocalTarotReadings()).toHaveLength(0);
    storage.failing = false;
    fireEvent.click(screen.getByRole("button", { name: "Try saving again" }));
    expect(listLocalTarotReadings()[0]?.interpretationStatus).toBe("local");
    fireEvent.click(home);
    expect(window.location.pathname).toBe("/app");
  });

  it.each(["pending", "ready"] as const)("checks the %s History entry before opening a new Ask question", async status => {
    stubCurrentApi(async () => jsonResponse({}, 503));
    const view = startReading();
    await waitFor(() => expect(listLocalTarotReadings()[0]?.interpretationStatus).toBe("local"));
    view.unmount();
    const saved = listLocalTarotReadings()[0]!;
    expect(loadActiveTarotSession()?.readingId).toBe(saved.id);
    saveLocalTarotReading({ ...saved, interpretationStatus: status });
    fireEvent.click(openAsk()[0]!);
    if (status === "pending") {
      expect(screen.getByText(/You have a reading in progress/)).toBeTruthy();
      expect(window.location.pathname).toBe("/app/ask");
    } else {
      await screen.findByDisplayValue("Should I move?");
      expect(window.location.pathname).toBe("/app/tarot");
      expect(getLocalTarotReading(saved.id)?.question).toBe(saved.question);
    }
  });

  it("never fills from a message the current reader cannot access", async () => {
    window.history.replaceState({ askMessageId: "other-profile", keep: true }, "", "/app/tarot");
    renderWithProviders(<TarotRoomFlow />);
    expect((await screen.findByRole("textbox") as HTMLTextAreaElement).value).toBe("");
    expect(window.history.state).toEqual({ keep: true });
  });

  it.each([false, true])("preserves an unfinished Tarot reading when the visit was closed=%s", async closed => {
    saveActiveTarotSession({
      phase: "prepare", question: "An earlier question", spreadId: "three", focusLabel: "Tarot room",
      design: { id: "deep-sea", label: "Deep Sea", mood: "quiet", deckStyleId: "nocturne", backStyle: "nocturne", cardBackId: "moon-tide", cardArtId: "original", backgroundId: "sea", background: "sea", glow: "#fff" },
      selectedCards: [], revealedIds: [],
    });
    const questions = openAsk();
    if (closed) markRoomVisitClosed("tarot");
    fireEvent.click(questions[0]!);
    if (closed) {
      await screen.findByDisplayValue("Should I move?");
    } else {
      expect(screen.getByText(/You have a reading in progress/)).toBeTruthy();
      expect(window.location.pathname).toBe("/app/ask");
    }
    expect(loadActiveTarotSession()).toMatchObject({ phase: "prepare", question: "An earlier question" });
  });
});

describe("Tarot card loading", () => {
  afterEach(() => { vi.useRealTimers(); });

  it("reveals the Ivory Gold Eight of Wands and falls back to the same rank on image failure", () => {
    const eight = createHiddenDeck().find(card => card.cardId === "eight-wands")!;
    const { container } = renderWithProviders(
      <ReadingReveal selectedCards={[eight]} revealedIds={[eight.visualId]} spread={SINGLE_SPREAD}
        cardArtId="ivory-gold" onReveal={vi.fn()} onRestart={vi.fn()} />,
    );
    const front = container.querySelector("img")!;
    expect(front.getAttribute("src")).toContain("/ivory-gold/cards/Wands08.webp");
    fireEvent.error(front);
    expect(front.getAttribute("src")).toBe(getTarotCardImage("eight-wands", "original"));
  });

  it("loads the lead and raised cards eagerly and defers the other visible cards", () => {
    const { container } = renderWithProviders(<TarotRoomFlow />);
    const prompts = Array.from(container.querySelectorAll('img[src*="/hint-classic/"]'));
    expect(prompts.map(image => image.getAttribute("loading"))).toEqual(["eager", "lazy", "eager", "lazy", "lazy"]);
    expect(prompts.every(image => image.getAttribute("decoding") === "async")).toBe(true);
  });

  it.each(["en", "zh", "es", "ja", "ko"] as const)("previews Love and names all six cards as the hand turns in %s", language => {
    localStorage.setItem("hint-language", language);
    const { container } = renderWithProviders(<TarotRoomFlow />);
    const copy = TRANSLATIONS[language];
    const fan = within(container.querySelector<HTMLElement>(".tarot-question-fan")!);
    const name = (key: string) => `${copy[`tarot.flow.prompt.${key}.category`]}, ${copy[`tarot.flow.prompt.${key}.question`]}`;
    expect(fan.getAllByRole("button").map(button => button.getAttribute("aria-label"))).toEqual([
      name("career"), name("decision"), copy["tarot.flow.question.useVoice"] + ", " + name("love"), name("timing"), name("truth"),
    ]);
    expect(screen.getByText(copy["tarot.flow.prompt.love.question"]!)).toBeTruthy();
    expect(copy["tarot.flow.question.suggested"]).toBeUndefined();
    expect(copy["tarot.flow.question.autoSpread"]).toBeUndefined();
    expect(container.querySelector(".tarot-question-preview small")).toBeNull();
    expect((screen.getByPlaceholderText(copy["tarot.flow.question.placeholder"]!) as HTMLTextAreaElement).value).toBe("");
    expect((screen.getByRole("button", { name: copy["common.next"] }) as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(fan.getByRole("button", { name: name("timing"), pressed: false }));
    expect(fan.getByRole("button", { name: name("self") }).querySelector("img")).toBeTruthy();
    expect(fan.getAllByRole("button")).toHaveLength(5);
    expect(loadActiveTarotSession()?.question ?? "").toBe("");
  });

  it.each([
    ["career", "career"], ["decision", "choice"], ["love", "love"],
    ["self", "self"], ["timing", "timing"], ["truth", "general"],
  ])(
    "turns to %s without sending and submits only on a centre tap",
    async (key, title) => {
      const request = vi.fn(async () => jsonResponse({}, 503));
      stubCurrentApi(request);
      const { container } = renderWithProviders(<TarotRoomFlow />);
      const fan = within(container.querySelector<HTMLElement>(".tarot-question-fan")!);
      const question = TRANSLATIONS.en[`tarot.flow.prompt.${key}.question`]!;
      const name = TRANSLATIONS.en[`tarot.flow.prompt.${key}.category`] + ", " + question;
      if (key === "self") fireEvent.keyDown(fan.getByRole("button", { pressed: true }), { key: "ArrowRight" });
      if (key !== "love") fireEvent.click(fan.getByRole("button", { name, pressed: false }));
      const picked = fan.getByRole("button", { pressed: true });
      expect(picked.getAttribute("aria-label")).toBe("Use this question, " + name);
      expect(picked.dataset.offset).toBe("0");
      expect(screen.getByRole("heading", { name: TRANSLATIONS.en[`tarot.flow.question.title.${title}`]! })).toBeTruthy();
      expect(fan.getAllByRole("button", { pressed: false }).map(card => card.dataset.offset)).toEqual(["-2", "-1", "1", "2"]);
      expect(container.querySelector(".tarot-question-preview p")?.textContent).toBe(question);
      expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe("");
      expect(request).not.toHaveBeenCalled();
      fireEvent.click(picked);
      await waitFor(() => expect(container.querySelector(".tarot-spread-question")?.textContent).toBe(question));
      expect(loadActiveTarotSession()).toMatchObject({ phase: "spreadRecommendation", question });
    },
  );

  it.each(["card", "empty send"])("returns a borrowed question to its card after %s and sends the new centre", async source => {
    stubCurrentApi(async () => jsonResponse({}, 503));
    const { container } = renderWithProviders(<TarotRoomFlow />);
    const work = TRANSLATIONS.en["tarot.flow.prompt.career.question"]!;
    fireEvent.click(screen.getByRole("button", { name: "Work, " + work }));
    fireEvent.click(screen.getByRole("button", { name: source === "card" ? "Use this question, Work, " + work : "Next" }));
    await waitFor(() => expect(container.querySelector(".tarot-spread-question")?.textContent).toBe(work));
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    const field = await screen.findByRole("textbox") as HTMLTextAreaElement;
    expect(field.value).toBe("");
    expect(screen.getByText("Or ask in your own words")).toBeTruthy();
    expect(screen.getByRole("button", { pressed: true }).getAttribute("aria-label")).toContain(work);
    fireEvent.click(screen.getByRole("button", { name: /^Decision,/ }));
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(container.querySelector(".tarot-spread-question")?.textContent).toBe(
      TRANSLATIONS.en["tarot.flow.prompt.decision.question"],
    ));
  });

  it("keeps the same headline on first entry, turns, Back and relaunch", async () => {
    stubCurrentApi(async () => jsonResponse({}, 503));
    const first = renderWithProviders(<TarotRoomFlow />);
    const headline = () => screen.getByRole("heading", { level: 1 }).textContent;
    const love = "What needs clarity in this connection?";
    const work = "What needs clarity around your next move?";
    expect(headline()).toBe(love);
    fireEvent.click(screen.getByRole("button", { name: /^Work,/ }));
    expect(headline()).toBe(work);
    fireEvent.click(screen.getByRole("button", { name: /^Love,/ }));
    expect(headline()).toBe(love);
    fireEvent.click(screen.getByRole("button", { name: /^Work,/ }));
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(first.container.querySelector(".tarot-spread-question")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    await screen.findByRole("textbox");
    expect(headline()).toBe(work);
    expect(loadActiveTarotSession()?.phase).toBe("question");
    first.unmount();

    const restored = renderWithProviders(<TarotRoomFlow />);
    expect(headline()).toBe(work);
    expect((screen.getByPlaceholderText("Or ask in your own words") as HTMLTextAreaElement).value).toBe("");
    expect(screen.getByRole("button", { pressed: true }).getAttribute("aria-label")).toContain(", Work, ");
    fireEvent.click(screen.getByRole("button", { name: /^Decision,/ }));
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(restored.container.querySelector(".tarot-spread-question")?.textContent).toBe(
      TRANSLATIONS.en["tarot.flow.prompt.decision.question"],
    ));
  });

  function restoreRoundFourQuestion(question: string) {
    // The previous build persisted only the question text, with no card or source.
    markRoomVisitStarted("tarot");
    const owner = getAnonId();
    localStorage.setItem(`hint_active_tarot_reading_v2:${owner}`, JSON.stringify({
      owner, clearVersion: "", version: 1, savedAt: Date.now(), phase: "question",
      question, spreadId: "three", focusLabel: "Tarot room",
      design: { ...ROOM_DESIGN, id: "sea", label: "Deep Sea", mood: "Quiet", deckStyleId: "rose", background: "#fff", glow: "#fff" },
      selectedCards: [], revealedIds: [],
    }));
    return renderWithProviders(<TarotRoomFlow />);
  }

  it.each([
    ["What should I know before my next job move?", "career", "career"],
    ["为什么我一直想到对方？", "love", "love"],
    ["¿Qué camino me conviene más ahora?", "decision", "choice"],
    ["感情の面で何を避けているのでしょう？", "self", "self"],
    ["지금 행동할 때일까요?", "timing", "timing"],
    ["見落としている本当のことは何ですか？", "truth", "general"],
  ])("restores the previous build's %s as a card in the current language", (question, key, title) => {
    restoreRoundFourQuestion(question);
    const prompt = TRANSLATIONS.en[`tarot.flow.prompt.${key}.question`]!;
    expect(screen.getByRole("button", { pressed: true }).getAttribute("aria-label")).toContain(prompt);
    expect(screen.getByText(prompt)).toBeTruthy();
    expect(screen.getByRole("heading", { name: TRANSLATIONS.en[`tarot.flow.question.title.${title}`]! })).toBeTruthy();
    expect((screen.getByPlaceholderText("Or ask in your own words") as HTMLTextAreaElement).value).toBe("");
  });

  it("keeps a previous draft one character away from a prompt editable and sends it", async () => {
    stubCurrentApi(async () => jsonResponse({}, 503));
    const draft = "What should I know before my next job move!";
    const { container } = restoreRoundFourQuestion(draft);
    expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe(draft);
    expect(screen.getByRole("heading", { name: "What needs clarity in this connection?" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(container.querySelector(".tarot-spread-question")?.textContent).toBe(draft));
  });

  it.each(["What is changing?", "Why do I keep thinking about them?"])(
    "restores typed text after Back, including a verbatim card question: %s", async draft => {
      stubCurrentApi(async () => jsonResponse({}, 503));
      const { container } = renderWithProviders(<TarotRoomFlow />);
      fireEvent.change(screen.getByRole("textbox"), { target: { value: draft } });
      fireEvent.click(screen.getByRole("button", { name: "Next" }));
      await waitFor(() => expect(container.querySelector(".tarot-spread-question")?.textContent).toBe(draft));
      fireEvent.click(screen.getByRole("button", { name: "Back" }));
      expect((await screen.findByRole("textbox") as HTMLTextAreaElement).value).toBe(draft);
    },
  );

  it.each([false, true])("follows fractional turns and ticks only at nearest-card changes, reduced=%s", reduced => {
    localStorage.setItem(HINT_PREFERENCES_STORAGE_KEY, JSON.stringify({ reduceMotion: reduced, soundAndHaptics: false }));
    vi.mocked(window.matchMedia).mockImplementation(query => ({
      matches: false, media: query, onchange: null, addListener: vi.fn(), removeListener: vi.fn(),
      addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
    }));
    const tick = vi.spyOn(feedback, "triggerHaptic").mockImplementation(() => undefined);
    const { container } = renderWithProviders(<TarotRoomFlow />);
    const stage = container.querySelector<HTMLElement>(".tarot-question-fan")!;
    Object.defineProperty(stage, "clientWidth", { value: 440 });
    const centre = () => within(stage).getByRole("button", { pressed: true });
    const point = (clientX: number) => ({ pointerId: 1, isPrimary: true, button: 0, clientX, clientY: 100 });
    fireEvent.pointerDown(centre(), point(320));
    fireEvent.pointerMove(stage, point(280));
    expect(stage.hasAttribute("data-dragging")).toBe(!reduced);
    expect(Number(centre().style.getPropertyValue("--position"))).toBeCloseTo(reduced ? 0 : -40 / 104);
    expect(tick).not.toHaveBeenCalled();
    fireEvent.pointerMove(stage, point(256));
    expect(centre().getAttribute("aria-label")).toContain(", Timing, ");
    expect(screen.getByRole("heading", { name: "What timing are you trying to understand?" })).toBeTruthy();
    expect(Number(centre().style.getPropertyValue("--position"))).toBeCloseTo(reduced ? 0 : 1 - 64 / 104);
    fireEvent.pointerMove(stage, point(220));
    expect(tick.mock.calls).toEqual([["soft"]]);
    fireEvent.pointerMove(stage, point(140));
    expect(centre().getAttribute("aria-label")).toContain(", Truth, ");
    expect(screen.getByRole("heading", { name: "What do you need help seeing clearly?" })).toBeTruthy();
    fireEvent.pointerMove(stage, point(185));
    fireEvent.pointerUp(stage, point(185));
    expect(centre().getAttribute("aria-label")).toContain(", Timing, ");
    expect(tick.mock.calls).toEqual([["soft"], ["soft"], ["soft"]]);
    expect(stage.hasAttribute("data-dragging")).toBe(false);
    expect(centre().style.getPropertyValue("--position")).toBe("0");
    expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe("");
  });

  it("wraps in both directions with the arrow keys and keeps the chosen card focused", () => {
    const { container } = renderWithProviders(<TarotRoomFlow />);
    const fan = within(container.querySelector<HTMLElement>(".tarot-question-fan")!);
    const centre = () => fan.getByRole("button", { pressed: true });
    for (const theme of ["Timing", "Truth", "Self", "Work", "Decision", "Love"]) {
      fireEvent.keyDown(centre(), { key: "ArrowRight" });
      expect(centre().getAttribute("aria-label")).toContain(", " + theme + ", ");
      expect(document.activeElement).toBe(centre());
    }
    fireEvent.keyDown(centre(), { key: "ArrowLeft" });
    expect(centre().getAttribute("aria-label")).toContain(", Decision, ");
  });

  it("turns once per horizontal swipe, ignores vertical drags and consumes the follow-up click", () => {
    const { container } = renderWithProviders(<TarotRoomFlow />);
    const fan = within(container.querySelector<HTMLElement>(".tarot-question-fan")!);
    const centre = () => fan.getByRole("button", { pressed: true });
    const drag = (dx: number, dy: number) => {
      const start = centre();
      fireEvent.pointerDown(start, { pointerId: 1, isPrimary: true, button: 0, clientX: 180, clientY: 200 });
      fireEvent.pointerUp(start, { pointerId: 1, clientX: 180 + dx, clientY: 200 + dy });
      fireEvent.click(start, { detail: 1 });
    };
    drag(-140, 10);
    expect(centre().getAttribute("aria-label")).toContain(", Timing, ");
    drag(50, 100);
    expect(centre().getAttribute("aria-label")).toContain(", Timing, ");
    drag(100, 2);
    expect(centre().getAttribute("aria-label")).toContain(", Love, ");
    expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe("");
  });

  it.each(["", "   ", "Should I change jobs?"])("sends the centred question only if the draft is blank (%j)", async draft => {
    stubCurrentApi(async () => jsonResponse({}, 503));
    const { container } = renderWithProviders(<TarotRoomFlow />);
    const field = screen.getByRole("textbox") as HTMLTextAreaElement;
    fireEvent.change(field, { target: { value: draft } });
    if (draft.trim()) {
      expect(container.querySelector(".tarot-question-preview p")?.textContent).toBe(draft);
      expect(screen.queryByText("Current question")).toBeNull();
      expect(screen.getByRole("heading", { name: "What needs clarity in this connection?" })).toBeTruthy();
    }
    const work = "What should I know before my next job move?";
    fireEvent.click(screen.getByRole("button", { name: "Work, " + work }));
    expect(container.querySelector(".tarot-question-preview p")?.textContent).toBe(work);
    expect(field.value).toBe(draft);
    expect(screen.getByRole("heading", { name: "What needs clarity around your next move?" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    const expected = draft.trim() || work;
    await waitFor(() => expect(container.querySelector(".tarot-spread-question")?.textContent).toBe(expected));
    expect(loadActiveTarotSession()).toMatchObject({ phase: "spreadRecommendation", question: expected });
  });

  it.each(["zh", "es", "ja", "ko"] as const)("translates every card back in %s without changing the art IDs", language => {
    localStorage.setItem("hint-language", language);
    window.history.replaceState({}, "", "/app/tarot?setup=1");
    renderWithProviders(<TarotRoomFlow />);
    const copy = TRANSLATIONS[language];
    fireEvent.click(screen.getByRole("button", { name: new RegExp("^" + copy["tarot.flow.design.back"]), pressed: false }));
    fireEvent.click(screen.getByRole("button", { name: copy["tarot.flow.design.showTokenStyles"] }));
    const backs = screen.getAllByTestId(/^tarot-card-back-/);
    expect(backs).toHaveLength(TAROT_CARD_BACK_CHOICES.length);
    for (const back of backs) {
      const label = back.querySelector("p")!.textContent!;
      expect(label).not.toMatch(/\{sign\}|Classic|Minimal | Early|Original Sky|Sky Deck|Moon Tide/);
      if (language !== "es") expect(label).not.toMatch(/[A-Za-z]{3}/);
    }
  });

  it("defers unselected backs when the locked gallery opens", () => {
    window.history.replaceState({}, "", "/app/tarot?hintPreview=embedded&setup=1");
    renderWithProviders(<TarotRoomFlow />);
    fireEvent.click(screen.getByRole("button", { name: /^Back/, pressed: false }));
    fireEvent.click(screen.getByRole("button", { name: "Show locked styles" }));
    const backs = screen.getAllByTestId(/^tarot-card-back-/);
    expect(backs.length).toBeGreaterThan(4);
    for (const back of backs) {
      const image = back.querySelector("img")!;
      expect(image.getAttribute("loading")).toBe(back.getAttribute("aria-pressed") === "true" ? "eager" : "lazy");
      expect(image.getAttribute("decoding")).toBe("async");
    }
  });

  it.each([
    { reduced: false, failed: false },
    { reduced: false, failed: true },
    { reduced: true, failed: false },
    { reduced: true, failed: true },
  ])("warms the first pair in sequence during a normal lead-in and only one with reduced motion, reduced=$reduced failed=$failed", async ({ reduced, failed }) => {
    localStorage.setItem(HINT_PREFERENCES_STORAGE_KEY, JSON.stringify({ reduceMotion: reduced, soundAndHaptics: false }));
    vi.mocked(window.matchMedia).mockImplementation(query => ({ matches: false, media: query, onchange: null, addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn() }));
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const cards = createHiddenDeck().slice(0, 3);
    const spread = SPREAD_CHOICES.find(item => item.id === "three")!;
    const onReveal = vi.fn();
    const decoded: string[] = [];
    vi.stubGlobal("Image", vi.fn(function () {
      const image = document.createElement("img");
      image.decode = async () => {
        decoded.push(image.getAttribute("src")!);
        if (failed) throw new Error("Image unavailable");
      };
      return image;
    }));
    const reveal = (ids: string[]) => (
      <LanguageProvider>
        <MotionPolicyProvider>
          <ReadingReveal selectedCards={cards} revealedIds={ids} spread={spread} cardArtId="hint-classic"
            autoReveal onReveal={onReveal} onRestart={() => {}} />
        </MotionPolicyProvider>
      </LanguageProvider>
    );
    const { container, rerender } = render(reveal([]));
    const sources = cards.map(card => getTarotCardImage(card.cardId, "hint-classic"));
    expect(decoded).toEqual(sources.slice(0, 1));
    expect(container.querySelector("img")).toBeNull();
    expect(onReveal).not.toHaveBeenCalled();
    await act(async () => { await vi.advanceTimersByTimeAsync(reduced ? 30 : 760); });
    expect(decoded).toEqual(sources.slice(0, reduced ? 1 : 2));
    expect(container.querySelector("img")).toBeNull();
    expect(onReveal).not.toHaveBeenCalled();
    await act(async () => { await vi.advanceTimersByTimeAsync(reduced ? 30 : 220); });
    expect(onReveal.mock.calls).toEqual([[cards[0]!.visualId]]);
    // A stalled first render must not let later flips catch up in a burst.
    await act(async () => { await vi.advanceTimersByTimeAsync(2_000); });
    expect(onReveal).toHaveBeenCalledTimes(1);
    rerender(reveal([cards[0]!.visualId]));
    await act(async () => { await vi.advanceTimersByTimeAsync(reduced ? 69 : 429); });
    expect(onReveal).toHaveBeenCalledTimes(1);
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(onReveal).toHaveBeenLastCalledWith(cards[1]!.visualId);
    expect(decoded).toEqual(sources.slice(0, 2));
    const front = container.querySelector("img")!;
    expect(front.getAttribute("src")).toBe(sources[0]);
    if (failed) {
      fireEvent.error(front);
      expect(front.getAttribute("src")).toBe(getTarotCardImage(cards[0]!.cardId));
      fireEvent.error(front);
      expect(container.contains(front)).toBe(false);
      expect(container.textContent).toContain(cards[0]!.name);
    }
  });
});

describe("Tarot Room components", () => {
  it("keeps a saved Soft Dawn room when starting a new question", () => {
    localStorage.setItem("hint.tarotRoomSetup.v1", JSON.stringify({ backgroundId: "dawn" }));
    expect(loadSavedTarotRoomSetup()?.backgroundId).toBe("dawn");
    renderWithProviders(<TarotRoomFlow />);
    expect(document.querySelector('[data-room-background="dawn"]')).toBeTruthy();
  });

  it("shows Soft Dawn in the picker with Dawn Mirror selected", () => {
    const preset = ROOM_PRESETS.find(item => item.id === "dawn")!;
    expect(preset.setup.backgroundId).toBe("dawn");
    localStorage.setItem("hint.tarotRoomSetup.v1", JSON.stringify(preset.setup));
    window.history.replaceState({}, "", "/app/tarot?hintPreview=embedded&setup=1");
    renderWithProviders(<TarotRoomFlow />);
    expect(screen.getByRole("button", { name: "Soft Dawn", pressed: true })).toBeTruthy();
  });

  it.each([["moon", "eclipse"], ["jade", "sea"]])("moves the retired %s preference to %s", (backgroundId, replacement) => {
    localStorage.setItem("hint.tarotRoomSetup.v1", JSON.stringify({ backgroundId, cardFaceId: "ivory-gold" }));
    expect(loadSavedTarotRoomSetup()).toMatchObject({ backgroundId: replacement, cardFaceId: "ivory-gold" });
  });

  it.each(["wisteria", "lotus"])("keeps a saved %s preference locked without a verified purchase", backgroundId => {
    localStorage.setItem("hint.tarotRoomSetup.v1", JSON.stringify({ backgroundId, cardFaceId: "ivory-gold" }));
    window.history.replaceState({}, "", "/app/tarot?hintPreview=embedded&setup=1");
    renderWithProviders(<TarotRoomFlow />);
    expect(screen.queryByTestId("tarot-room-background-" + backgroundId)).toBeNull();
    expect(screen.getByTestId("tarot-room-background-stars").getAttribute("aria-pressed")).toBe("true");
    expect(loadSavedTarotRoomSetup()?.backgroundId).toBe(backgroundId);
  });

  it.each(["stars", "dawn", "sea", "silk", "eclipse", "aurora", "dunes"])("saves the %s room from the background picker", id => {
    window.history.replaceState({}, "", "/app/tarot?hintPreview=embedded&setup=1");
    renderWithProviders(<TarotRoomFlow />);
    const room = screen.getByTestId("tarot-room-background-" + id);
    fireEvent.click(room);
    expect(room.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Save room" }));
    expect(loadSavedTarotRoomSetup()?.backgroundId).toBe(id);
  });

  it("compares the same card across decks and only saves the chosen artwork", async () => {
    window.history.replaceState({}, "", "/app/tarot?hintPreview=embedded&setup=1");
    renderWithProviders(<TarotRoomFlow />);
    fireEvent.click(screen.getByRole("button", { name: /^Front/ }));
    expect(screen.queryByRole("combobox", { name: "Preview card" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Compare all 78 cards" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Preview card" }), { target: { value: "king-swords" } });
    const image = () => screen.getByTestId("deck-comparison").querySelector("img")!;
    expect(image().src).toContain("/hint-classic/cards/Swords14.jpg");
    for (const id of ["sunset", "ivory-gold", "heritage"]) {
      const choice = screen.getByTestId("tarot-card-front-" + id);
      expect(choice.querySelector("img")?.src).toContain("/" + id + "/cards/Swords14.webp");
      fireEvent.click(choice);
      expect(image().src).toContain("/" + id + "/cards/Swords14.webp");
    }
    fireEvent.click(screen.getByRole("button", { name: "Reversed" }));
    expect(image().style.transform).toBe("rotate(180deg)");
    fireEvent.error(image());
    expect(screen.getByText("Preview unavailable")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(image().src).toContain("Swords14.webp");
    fireEvent.click(screen.getByRole("button", { name: "Next card" }));
    expect(image().src).toContain("Pentacles01.webp");
    expect(loadSavedTarotRoomSetup()?.cardFaceId).not.toBe("heritage");
    fireEvent.click(screen.getByRole("button", { name: "Save room" }));
    expect(loadSavedTarotRoomSetup()?.cardFaceId).toBe("heritage");
  });

  it("keeps Ivory Gold selected after saving and reopening the room", async () => {
    const openSettings = () => {
      window.history.replaceState({}, "", "/app/tarot?hintPreview=embedded&setup=1");
      const room = renderWithProviders(<TarotRoomFlow />);
      fireEvent.click(screen.getByRole("button", { name: /^Front/ }));
      return room;
    };
    const room = openSettings();
    const gold = screen.getByRole("button", { name: "Ivory Gold" });
    expect(gold.querySelector("img")?.src).toContain("/ivory-gold/cards/02-TheHighPriestess.webp");
    fireEvent.click(gold);
    fireEvent.click(screen.getByRole("button", { name: "Save room" }));
    expect(loadSavedTarotRoomSetup()?.cardFaceId).toBe("ivory-gold");
    room.unmount();
    openSettings();
    expect(await screen.findByRole("button", { name: "Ivory Gold", pressed: true })).toBeTruthy();
  });

  it.each([false, true])("keeps preview artwork until the latest selected front loads, reduced=%s", async reduced => {
    localStorage.setItem(HINT_PREFERENCES_STORAGE_KEY, JSON.stringify({ reduceMotion: reduced, soundAndHaptics: false }));
    vi.mocked(window.matchMedia).mockImplementation(query => ({ matches: false, media: query, onchange: null, addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn() }));
    const pendingImages: HTMLImageElement[] = [];
    vi.stubGlobal("Image", vi.fn(function () {
      const image = document.createElement("img");
      pendingImages.push(image);
      return image;
    }));
    window.history.replaceState({}, "", "/app/tarot?hintPreview=embedded&setup=1");
    renderWithProviders(<TarotRoomFlow />);
    const preview = await screen.findByTestId("tarot-design-front-preview");
    const original = preview.querySelector("img")!.src;
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /^Front/ }));
    await user.click(screen.getByTestId("tarot-card-front-heritage"));
    const abandoned = pendingImages.at(-1)!;
    await user.click(screen.getByTestId("tarot-card-front-sunset"));
    const latest = pendingImages.at(-1)!;
    fireEvent.error(abandoned);
    fireEvent.load(abandoned);
    expect(preview.querySelectorAll("img")).toHaveLength(1);
    expect(preview.querySelector("img")!.src).toBe(original);
    fireEvent.load(latest);
    if (!reduced) {
      expect(preview.querySelectorAll("img")).toHaveLength(2);
      expect(preview.querySelector("img")!.style.opacity).toBe("1");
      expect(preview.querySelectorAll("img")[1]!.style.opacity).toBe("0");
    }
    await waitFor(() => {
      expect(preview.querySelectorAll("img")).toHaveLength(1);
      expect(preview.querySelector("img")!.src).toBe(latest.src);
      expect(preview.querySelector("img")!.style.opacity).toBe("1");
    });
    await user.click(screen.getByTestId("tarot-card-front-heritage"));
    fireEvent.error(pendingImages.at(-1)!);
    expect(screen.queryByTestId("tarot-design-front-preview")).toBeNull();
    await user.click(screen.getByRole("button", { name: /^Room/ }));
    expect(screen.getAllByTestId(/^tarot-room-background-/)).toHaveLength(7);
    for (const id of ["stars", "dawn", "sea", "silk", "eclipse", "aurora", "dunes"]) {
      const swatch = screen.getByTestId(`tarot-room-background-${id}`).querySelector("span");
      expect(swatch?.style.background).toBe(`var(--tarot-room-${id}-surface)`);
    }
    await user.click(screen.getByTestId("tarot-room-background-stars"));
    await user.click(screen.getByTestId("tarot-room-background-dunes"));
    await waitFor(() => {
      const backgrounds = document.querySelectorAll<HTMLElement>("[data-design-preview-background]");
      expect(backgrounds).toHaveLength(1);
      expect(backgrounds[0]!.dataset.designPreviewBackground).toBe("dunes");
      expect(backgrounds[0]!.style.background).toBe("var(--tarot-room-dunes-surface)");
      expect(backgrounds[0]!.style.opacity).toBe("1");
    });
  });

  it.each([
    { reduced: false, phase: "prepare" as const, keyboard: false },
    { reduced: false, phase: "pick" as const, keyboard: true },
    { reduced: true, phase: "prepare" as const, keyboard: true },
    { reduced: true, phase: "pick" as const, keyboard: false },
  ])("Back from $phase returns to an interactive step and stays there, reduced=$reduced keyboard=$keyboard", async ({ reduced, phase, keyboard }) => {
    localStorage.setItem(HINT_PREFERENCES_STORAGE_KEY, JSON.stringify({ reduceMotion: reduced, soundAndHaptics: false }));
    vi.mocked(window.matchMedia).mockImplementation(query => ({ matches: false, media: query, onchange: null, addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn() }));
    const deck = createHiddenDeck();
    saveActiveTarotSession({ phase, question: "Keep this fictional question", spreadId: "three", focusLabel: "Clear signal",
      design: { id: "sea", label: "Deep Sea", mood: "Fixture", deckStyleId: "rose", backStyle: "rose", cardBackId: ORIGINAL_SKY_BACK, cardArtId: "hint-classic", backgroundId: "sea", background: "#fff", glow: "#fff" },
      selectedCards: [], revealedIds: [], deck,
    });
    renderWithProviders(<TarotRoomFlow />);
    if (phase === "prepare") await screen.findByRole("button", { name: "Auto Wash" }, { timeout: 4500 });
    else await screen.findByRole("heading", { name: "Pick Cards" });
    const back = screen.getByRole("button", { name: /^Back$/ });
    if (keyboard) { back.focus();await userEvent.setup().keyboard("{Enter}"); }
    else await userEvent.setup().click(back);
    const control = phase === "pick" ? "Auto Wash" : "Begin the ritual";
    await screen.findByRole("button", { name: control }, { timeout: 4500 });
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 1600)); });
    expect(screen.getByRole("button", { name: control })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Cutting the deck." })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Pick Cards" })).toBeNull();
    expect(loadActiveTarotSession()?.question).toBe("Keep this fictional question");
    expect(loadActiveTarotSession()?.spreadId).toBe("three");
    expect(document.querySelector('[data-room-background="sea"]')).toBeTruthy();
    if (keyboard) expect(document.activeElement).toBe(back);
  }, 15000);

  it("keeps the chosen room on Reveal, the progress line and Read my Hint", async () => {
    const deck = createHiddenDeck();
    saveActiveTarotSession({
      phase: "pick", question: "Where should I start?", spreadId: "three", focusLabel: "Three cards",
      design: { ...ROOM_DESIGN, id: "sea", label: "Deep Sea", mood: "Quiet", deckStyleId: "rose", background: "#fff", glow: "#fff" },
      selectedCards: deck.slice(0, 3), revealedIds: [], deck,
    });
    renderWithProviders(<TarotRoomFlow />);
    const reveal = await screen.findByRole("button", { name: "Reveal Reading" });
    expect(reveal.closest("[data-tarot-room]")?.getAttribute("data-tarot-room")).toBe("sea");
    fireEvent.click(reveal);
    const read = await screen.findByRole("button", { name: /read my hint/i }, { timeout: 4000 });
    const review = read.closest("[data-tarot-room]");
    expect(review?.getAttribute("data-tarot-room")).toBe("sea");
    expect(review?.querySelector(".tarot-review-track .tarot-review-fill")).toBeTruthy();
  });

  it("does not mistake next for an ex-partner when recommending an offline spread", async () => {
    stubCurrentApi(vi.fn(async () => jsonResponse({ error: "Offline test" }, 503)));
    renderWithProviders(<TarotRoomFlow />);
    fireEvent.change(screen.getByPlaceholderText("Or ask in your own words"), { target: { value: "What is my next chapter asking of me?" } });
    expect(screen.getByRole("heading", { name: "What needs clarity in this connection?" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^Next$/ }));
    await screen.findByRole("heading", { name: /^Three cards$/ });
    expect(loadActiveTarotSession()?.focusLabel).toBe("The bigger picture");
  });

  it("keeps the question and room picker titles with Hint below the navigation", async () => {
    const roomStyles = readFileSync(resolve(__dirname, "tarot-room-theme.css"), "utf8");
    renderWithProviders(<HintGuideProvider enabled><style>{roomStyles}</style><TarotRoomFlow /></HintGuideProvider>);
    const navigation = document.querySelector("[data-tarot-navigation]")!;

    async function checkStep(name: string) {
      const title = await screen.findByRole("heading", { name });
      const scroll = title.closest(".hint-app-scroll")!;
      const viewport = scroll.parentElement!;
      expect(viewport.hasAttribute("data-guide-fade")).toBe(true);
      expect(viewport.classList.contains("row-start-2")).toBe(true);
      expect(viewport.parentElement).toBe(navigation.parentElement);
      expect(getComputedStyle(navigation.parentElement!).gridTemplateRows).toBe("auto minmax(0, 1fr)");
      expect(getComputedStyle(navigation).position).toBe("relative");
      expect(getComputedStyle(viewport).getPropertyValue("--hint-scroll-fade")).toBe("8px");
      expect(scroll.querySelector("[data-hint-guide-slot]")).toBeTruthy();
      expect(scroll.contains(navigation)).toBe(false);
    }

    await checkStep("What needs clarity in this connection?");
    const setup = screen.getByRole("button", { name: "Tarot room setup" });
    expect(setup.hasAttribute("aria-pressed")).toBe(false);
    fireEvent.click(setup);
    await checkStep("Decorate your room.");
    expect(screen.getByRole("button", { name: "Tarot room setup" }).getAttribute("aria-current")).toBe("page");
  });

  it("reserves the reading guide's full height beside the title", () => {
    renderWithProviders(<HintGuideProvider enabled>
      <TarotHintReadingChat selectedCards={[]} spread={SINGLE_SPREAD} archiveOnOpen={false} onBack={vi.fn()} />
    </HintGuideProvider>);
    const header = screen.getByTestId("tarot-reading-header");
    const title = within(header).getByRole("heading", { name: "Hint" });
    const slot = header.querySelector("[data-hint-guide-slot]")!;
    const bounds = slot.parentElement!;
    expect(bounds.parentElement).toBe(title.parentElement);
    expect(bounds.parentElement?.className).toContain("items-center");
    expect(bounds.parentElement?.className).toContain("gap-2");
    expect(bounds.className).toContain("h-14 w-14");
    expect(bounds.className).toContain("overflow-hidden");
    expect(bounds.className).toContain("empty:hidden");
    expect(slot.className).toContain("h-full w-full");
    expect(bounds.className + slot.className).not.toMatch(/-m[ytb]-/);
    expect(within(header).getByRole("button", { name: "Reading options" })).toBeTruthy();
  });

  it("answers first and pairs each card with its explanation in the chat", async () => {
    const user = userEvent.setup();
    const cards = createHiddenDeck().slice(0, 3);
    const { reading: saved } = saveLocalTarotReading({
      spreadType: "three", spreadLabel: "Three cards", roomDesign: ROOM_DESIGN,
      question: "What deserves my attention?", shortAnswer: "Take your time.",
      questionMeaning: "Choose one thing.", cardMeanings: ["Past meaning", "Present meaning", "Next meaning"],
      structuredReading: {
        signal_type: "opening", overall_summary: "Take your time.",
        cards: cards.map((card, index) => ({ position: ["Past", "Present", "Next"][index]!, card_name: card.name, orientation: card.orientation, meaning: ["Past meaning", "Present meaning", "Next meaning"][index]! })),
        cards_connection: "The whole spread points toward one practical choice.",
        final_action_advice: "Choose one thing.", follow_up_invitation: "What would help?",
      },
      cards: cards.map((card, index) => ({ ...card, positionLabel: ["Past", "Present", "Next"][index]!, keywords: ["clarity"] })),
    });
    renderWithProviders(<TarotHintReadingChat selectedCards={cards} spread={{ ...SINGLE_SPREAD, cardCount: 3 }}
      question={saved.question} archivedReading={saved} archiveOnOpen={false} onBack={vi.fn()} />);
    const feed = screen.getByTestId("tarot-reading-feed");
    expect(feed.contains(screen.getByText(saved.question!))).toBe(true);
    expect(feed.contains(screen.getByTestId("tarot-reading-header"))).toBe(false);
    expect(feed.contains(screen.getByTestId("tarot-follow-up-composer"))).toBe(false);
    expect(within(screen.getByTestId("tarot-reading-header")).getAllByRole("button")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Refresh the interpretation" })).toBeNull();
    expect(screen.queryByTestId("tarot-reading-card-strip")).toBeNull();
    const answer = screen.getByTestId("tarot-short-answer");
    const meanings = screen.getByRole("list", { name: "Cards" });
    const synthesis = screen.getByTestId("tarot-cards-synthesis");
    expect(answer.compareDocumentPosition(meanings) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(meanings.compareDocumentPosition(synthesis) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(meanings).getAllByRole("listitem")).toHaveLength(3);
    expect(within(meanings).getAllByRole("heading").map(heading => heading.textContent)).toEqual(cards.map((card, index) => `${index + 1}. ${card.name}`));
    expect(screen.getByText("Saved in History. You can leave and come back later.").closest("section")?.className).toBe("sr-only");
    expect(screen.queryByRole("button", { name: "History" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Receive" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Read a little further" })).toBeNull();
    for (const [index, item] of within(meanings).getAllByRole("listitem").entries()) {
      expect(within(item).getByRole("button", { name: `Preview ${["Past", "Present", "Next"][index]}, ${cards[index]!.name}, ${cards[index]!.orientation}` })).toBeTruthy();
      expect(within(item).getByText(["Past meaning", "Present meaning", "Next meaning"][index]!)).toBeTruthy();
    }
    const cardButton = within(meanings).getAllByRole("button")[1]!;
    await user.click(cardButton);
    expect(screen.getByRole("dialog", { name: cards[1]!.name })).toBeTruthy();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.activeElement).toBe(cardButton);
    await chooseReadingOption("Deeper reading");
    expect(screen.getByRole("button", { name: "Read a little further" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Close deeper reading" }));
    expect(screen.queryByRole("button", { name: "Read a little further" })).toBeNull();
  });

  it("shows the voice bar while listening, puts confirmed words in the editable box and never sends them by itself", async () => {
    const user = userEvent.setup();
    const card = createHiddenDeck()[0]!;
    const { reading: saved } = saveLocalTarotReading({
      spreadType: "single", spreadLabel: "One card", shortAnswer: "Pause.", questionMeaning: "Reflect.",
      cardMeanings: ["Signal: Your card."], cards: [{ ...card, positionLabel: "Signal", keywords: [] }],
    });
    let callbacks!: Parameters<typeof speech.startHintSpeechRecognition>[0];
    const cancel = vi.fn(async () => undefined);
    vi.spyOn(speech, "startHintSpeechRecognition").mockImplementation(async options => {
      callbacks = options;
      options.onStart?.();
      return { stop: vi.fn(async () => undefined), cancel };
    });
    const fetch = vi.fn().mockResolvedValue(jsonResponse({ message: "A response to your voice draft." }));
    stubCurrentApi(fetch);
    const mounted = renderWithProviders(<TarotHintReadingChat selectedCards={[card]} spread={SINGLE_SPREAD} archivedReading={saved} archiveOnOpen={false} />);
    const composer = () => screen.getByTestId("tarot-follow-up-composer") as HTMLTextAreaElement;
    await user.type(composer(), "About today:");
    await user.click(screen.getByRole("button", { name: "Start voice input" }));
    act(() => callbacks.onTranscript("what should I try?"));
    // The live bar takes the box's place; the words heard so far show above it.
    expect(screen.queryByTestId("tarot-follow-up-composer")).toBeNull();
    expect(screen.getByRole("img", { name: "I'm listening..." })).toBeTruthy();
    expect(screen.getByText("About today: what should I try?")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Send follow-up" })).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Use these words" }));
    act(() => callbacks.onTranscript("late transcript"));
    expect(composer().value).toBe("About today: what should I try?");
    expect(composer().readOnly).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Send follow-up" }));
    expect(await screen.findByText("A response to your voice draft.")).toBeTruthy();
    expect(fetch).toHaveBeenCalledOnce();
    await user.click(screen.getByRole("button", { name: "Start voice input" }));
    act(() => { callbacks.onTranscript("What about tomorrow?"); callbacks.onEnd(); callbacks.onEnd(); });
    // A turn that ends by itself keeps its words in the box as well; only Send sends.
    expect(composer().value).toBe("What about tomorrow?");
    expect(fetch).toHaveBeenCalledOnce();
    await user.click(screen.getByRole("button", { name: "Start voice input" }));
    act(() => callbacks.onTranscript("never mind"));
    await user.click(screen.getByRole("button", { name: "Cancel voice input" }));
    expect(composer().value).toBe("What about tomorrow?");
    await user.click(screen.getByRole("button", { name: "Send follow-up" }));
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    expect(JSON.parse(fetch.mock.calls[1][1].body).followUp).toBe("What about tomorrow?");
    await waitFor(() => expect((screen.getByRole("button", { name: "Start voice input" }) as HTMLButtonElement).disabled).toBe(false));
    await user.click(screen.getByRole("button", { name: "Start voice input" }));
    const activeSignal = callbacks.signal!;
    mounted.unmount();
    expect(activeSignal.aborted).toBe(true);
    expect(cancel).toHaveBeenCalledTimes(4);
  });

  it("keeps typing available if chat dictation is unavailable or denied", async () => {
    const user = userEvent.setup();
    const card = createHiddenDeck()[0]!;
    const { reading: saved } = saveLocalTarotReading({
      spreadType: "single", spreadLabel: "One card", shortAnswer: "Pause.", questionMeaning: "Reflect.",
      cardMeanings: ["Signal: Your card."], cards: [{ ...card, positionLabel: "Signal", keywords: [] }],
    });
    vi.spyOn(speech, "startHintSpeechRecognition").mockImplementation(async options => {
      options.onError("permission");
      options.onEnd();
      throw new Error("Denied");
    });
    renderWithProviders(<TarotHintReadingChat selectedCards={[card]} spread={SINGLE_SPREAD} archivedReading={saved} archiveOnOpen={false} />);
    await user.click(screen.getByRole("button", { name: "Start voice input" }));
    expect(screen.getByRole("alert").textContent).toMatch(/microphone|mic/i);
    const composer = screen.getByTestId("tarot-follow-up-composer") as HTMLTextAreaElement;
    await user.type(composer, "I can still type.");
    expect(composer.value).toBe("I can still type.");
    expect(composer.readOnly).toBe(false);
  });

  it.each(["receipt", "card"] as const)("the %s modal keeps keyboard focus inside, closes on Escape and restores its opener", async (kind) => {
    const user = userEvent.setup();
    const card = createHiddenDeck()[0]!;
    const { reading: saved } = saveLocalTarotReading({
      spreadType: "single", spreadLabel: "One card", roomDesign: ROOM_DESIGN,
      question: "A private question", shortAnswer: "An archived answer.",
      questionMeaning: "Take one step.", cardMeanings: ["Signal: Your card."],
      cards: [{ ...card, positionLabel: "Signal", keywords: ["clarity"] }],
    });
    renderWithProviders(<TarotHintReadingChat selectedCards={[card]} spread={SINGLE_SPREAD} question={saved.question} archivedReading={saved} archiveOnOpen={false} />);
    const opener = screen.getByRole("button", { name: kind === "receipt" ? "Reading options" : /^Preview Signal,/ });
    if (kind === "receipt") await chooseReadingOption("Receive");
    else await user.click(opener);
    const dialog = screen.getByRole("dialog", { name: kind === "receipt" ? "A letter to keep" : card.name });
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    const chatContent = document.querySelector<HTMLElement>("[data-tarot-chat-content]")!;
    if (kind === "card") {
      expect(chatContent.style.visibility).toBe("hidden");
      expect(chatContent.hasAttribute("inert")).toBe(true);
      expect(chatContent.contains(dialog)).toBe(false);
      expect(getComputedStyle(dialog).visibility).toBe("visible");
    }
    // Keyboard navigation must not reach the hidden follow-up form or history actions.
    for (let step = 0; step < 8; step++) { await user.tab(); expect(dialog.contains(document.activeElement)).toBe(true); }
    for (let step = 0; step < 8; step++) { await user.tab({ shift: true }); expect(dialog.contains(document.activeElement)).toBe(true); }
    expect(screen.queryByRole("button", { name: "Return home" })).toBeNull();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(opener));
    expect(chatContent.style.visibility).toBe("");
    expect(chatContent.hasAttribute("inert")).toBe(false);
    expect(screen.getByRole("button", { name: "Return home" })).toBeTruthy();
  });

  it("keeps an archived interpretation and original position labels when the app language changes", async () => {
    const user = userEvent.setup();
    const card = createHiddenDeck()[0]!;
    const structuredReading = {
      signal_type: "opening" as const,
      overall_summary: "This is the complete answer saved in the original language.",
      cards: [{ card_name: card.name, orientation: card.orientation, position: "Original position", meaning: "This is the original complete card explanation." }],
      final_action_advice: "Keep the original advice.",
      follow_up_invitation: "Explore the original interpretation.",
    };
    const { reading: saved } = saveLocalTarotReading({
      spreadType: "single", spreadLabel: "Original spread", roomDesign: ROOM_DESIGN,
      structuredReading, shortAnswer: structuredReading.overall_summary,
      questionMeaning: structuredReading.final_action_advice,
      cardMeanings: [`Original position: ${structuredReading.cards[0]!.meaning}`],
      cards: [{ cardId: card.cardId, visualId: card.visualId, name: card.name, orientation: card.orientation, positionLabel: "Original position", keywords: ["clarity"] }],
      interpretationStatus: "ready",
    });
    localStorage.setItem("hint-language", "zh");
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ source: "api", message: "A reply about the original card." }));
    stubCurrentApi(fetchMock);
    renderWithProviders(<TarotHintReadingChat selectedCards={[card]} spread={SINGLE_SPREAD} archivedReading={saved} archiveOnOpen={false} />);
    expect(screen.getByText(structuredReading.overall_summary)).toBeTruthy();
    expect(screen.getByText(structuredReading.cards[0]!.meaning)).toBeTruthy();
    expect(screen.getByText(/Original spread/)).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
    await user.type(screen.getByPlaceholderText("继续问你想理解的部分……"), "What next?");
    fireEvent.keyDown(screen.getByPlaceholderText("继续问你想理解的部分……"), { key: "Enter", code: "Enter" });
    expect(await screen.findByText("A reply about the original card.")).toBeTruthy();
    const request = JSON.parse(fetchMock.mock.calls[0]![1].body);
    expect(request.cards[0].position).toBe("Original position");
    const restored = getLocalTarotReading(saved.id, saved.anonId)!;
    expect(restored.structuredReading).toEqual(structuredReading);
    expect(restored.cards).toEqual(saved.cards);
    expect(restored.spreadLabel).toBe("Original spread");
  });

  it.each(["close", "unmount"] as const)("cancels pending receipt preparation on %s and reopens the public printer", async (departure) => {
    const user = userEvent.setup();
    const card = createHiddenDeck()[0]!;
    const { reading: saved } = saveLocalTarotReading({
      spreadType: "single", spreadLabel: "One card", roomDesign: ROOM_DESIGN,
      question: "My private question?", shortAnswer: "The original private answer.",
      questionMeaning: "Take one step.", cardMeanings: ["Signal: Your card."],
      cards: [{ ...card, positionLabel: "Signal", keywords: ["clarity"] }],
    });
    let finish!: (blob: Blob) => void;
    const preparing = new Promise<Blob>((resolve) => { finish = resolve; });
    const create = vi.spyOn(receiptSharing, "createTarotReceiptBlob").mockReturnValueOnce(preparing);
    const share = vi.spyOn(receiptSharing, "shareTarotReceipt").mockResolvedValue("saved");
    const view = renderWithProviders(<TarotHintReadingChat selectedCards={[card]} spread={SINGLE_SPREAD} question={saved.question} archivedReading={saved} archiveOnOpen={false} />);
    await chooseReadingOption("Receive");
    const dialog = within(screen.getByRole("dialog", { name: "A letter to keep" }));
    expect(dialog.queryByRole("checkbox")).toBeNull();
    expect(dialog.queryByRole("button", { name: "Share receipt" })).toBeNull();
    expect(dialog.queryByRole("button", { name: "Tap to reveal" })).toBeNull();
    const action = dialog.getByText("Share receipt", { selector: "button" });
    fireEvent.click(action);
    fireEvent.click(action);
    await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    expect(create.mock.calls[0]![0].question).toBeUndefined();
    expect((action as HTMLButtonElement).disabled).toBe(true);
    const signal = create.mock.calls[0]![1]!.signal!;
    if (departure === "unmount") view.unmount();
    else {
      await user.click(dialog.getByRole("button", { name: "Back" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    }
    expect(signal.aborted).toBe(true);
    await act(async () => finish(new Blob(["receipt"], { type: "image/png" })));
    expect(share).not.toHaveBeenCalled();

    if (departure === "close") {
      create.mockResolvedValueOnce(new Blob(["new receipt"], { type: "image/png" }));
      await chooseReadingOption("Receive");
      const reopened = within(screen.getByRole("dialog", { name: "A letter to keep" }));
      expect(reopened.queryByRole("checkbox")).toBeNull();
      expect(reopened.queryByRole("button", { name: "Tap to reveal" })).toBeNull();
      await waitFor(() => expect((reopened.getByRole("button", { name: "Share receipt" }) as HTMLButtonElement).disabled).toBe(false));
      await user.click(reopened.getByRole("button", { name: "Share receipt" }));
      await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
      expect(create.mock.calls[1]![0].question).toBeUndefined();
      expect(create.mock.calls[1]![0].insight).not.toBe(saved.shortAnswer);
    }
  });

  it.each([
    { design: ROOM_DESIGN, expected: "sea" },
    { design: { ...ROOM_DESIGN, backgroundId: "dawn" as const }, expected: "dawn" },
    { design: undefined, expected: "stars" },
  ])("reopens a saved reading on the $expected surface", ({ design, expected }) => {
    const card = createHiddenDeck()[0]!;
    const { reading } = saveLocalTarotReading({
      spreadType: "single", spreadLabel: "One card", roomDesign: design,
      shortAnswer: "Look again.", questionMeaning: "One step.", cardMeanings: ["Signal: Your card."],
      cards: [{ ...card, positionLabel: "Signal", keywords: ["clarity"] }],
    });
    const view = renderWithProviders(<TarotHintReadingChat selectedCards={[card]} spread={SINGLE_SPREAD} archivedReading={reading} archiveOnOpen={false} />);
    const room = view.container.querySelector<HTMLElement>("[data-room-background]");
    expect(room?.dataset.roomBackground).toBe(expected);
    expect(room?.dataset.tarotRoom).toBe(expected);
    expect(room?.style.background).toBe(`var(--tarot-room-${expected}-surface)`);
  });

  it.each(["local", "pending", "ready"] as const)("copies and reads aloud the same %s interpretation as the receipt", async interpretationStatus => {
    const user = userEvent.setup();
    const play = vi.fn().mockResolvedValue(true);
    vi.spyOn(speechPlayback, "useTarotSpeechPlayback").mockReturnValue({ id: null, status: "idle", play, stop: vi.fn() });
    const card = createHiddenDeck()[0]!;
    const { reading: saved } = saveLocalTarotReading({
      spreadType: "single", spreadLabel: "One card", interpretationStatus,
      shortAnswer: "An archived answer.", questionMeaning: "Take one step.", cardMeanings: ["Signal: Your card."],
      cards: [{ ...card, positionLabel: "Signal", keywords: ["clarity"] }],
    });
    renderWithProviders(<TarotHintReadingChat selectedCards={[card]} spread={SINGLE_SPREAD} archivedReading={saved} archiveOnOpen={false} />);
    await user.click(screen.getByRole("button", { name: "Copy response" }));
    const copied = await navigator.clipboard.readText();
    await user.click(screen.getByRole("button", { name: "Read aloud" }));
    expect(play).toHaveBeenCalledWith(copied, "initial-reading");
    const notice = buildTarotReceiptModel(saved, false).notice;
    expect(copied.startsWith(notice ? notice + "\n\nAn archived answer." : "An archived answer.")).toBe(true);
    expect(getLocalTarotReading(saved.id, saved.anonId)?.shortAnswer).toBe("An archived answer.");
  });

  it("keeps a late HTML fallback in its own History entry when another draw is active", async () => {
    markRoomVisitStarted("tarot");
    const [first, next] = createHiddenDeck();
    const session = {
      phase: "reading" as const, question: "What should I try?", spreadId: "single", focusLabel: "Clear signal",
      design: { ...ROOM_DESIGN, id: "sea", label: "Deep Sea", mood: "Quiet", deckStyleId: "rose", background: "#fff", glow: "#fff" },
      selectedCards: [first!], revealedIds: [first!.visualId],
    };
    saveActiveTarotSession(session);
    let finish!: (response: Response) => void;
    const fetchMock = vi.fn().mockReturnValueOnce(new Promise<Response>(resolve => { finish = resolve; }))
      .mockResolvedValueOnce(jsonResponse({}, 503));
    stubCurrentApi(fetchMock);
    const view = renderWithProviders(<TarotRoomFlow />);
    const firstId = loadActiveTarotSession()!.readingId!;
    expect(getLocalTarotReading(firstId)?.interpretationStatus).toBe("pending");

    // A second tab draws for the same question before the first request finishes.
    saveActiveTarotSession({ ...session, selectedCards: [next!], revealedIds: [next!.visualId] });
    const newerSession = loadActiveTarotSession();
    await act(async () => {
      finish(new Response("<!doctype html><title>App shell</title>", { headers: { "Content-Type": "text/html" } }));
    });
    expect((await screen.findByTestId("tarot-fallback-notice")).textContent).toContain("general card meanings");
    expect(getLocalTarotReading(firstId)).toMatchObject({
      interpretationStatus: "local", cards: [{ visualId: first!.visualId }],
    });
    expect(loadActiveTarotSession()).toEqual(newerSession);
    view.unmount();

    renderWithProviders(<TarotRoomFlow />);
    await screen.findByTestId("tarot-fallback-notice");
    expect(screen.getByRole("button", { name: `Preview The Message, ${next!.name}, ${next!.orientation}` })).toBeTruthy();
    const nextId = loadActiveTarotSession()!.readingId!;
    expect(nextId).not.toBe(firstId);
    expect(getLocalTarotReading(nextId)?.cards[0]?.visualId).toBe(next!.visualId);
  });

  it.each(["en", "zh", "es", "ja", "ko"] as const)("keeps a failed reading in %s and reopens the original draw", async language => {
    localStorage.setItem("hint-language", language);
    stubCurrentApi(vi.fn(async () => jsonResponse({}, 503)));
    const card = { ...createHiddenDeck().find(item => item.cardId === "17-star")!, orientation: "upright" as const };
    const copy = TRANSLATIONS[language];
    const local = getDailyPullById(card.cardId, language);
    const saved = vi.fn();
    renderWithProviders(<TarotHintReadingChat selectedCards={[card]} spread={SINGLE_SPREAD}
      onArchived={saved} onBack={vi.fn()} />);
    await screen.findByTestId("tarot-fallback-notice");
    expect(screen.getByTestId("tarot-short-answer").textContent).toContain(copy["tarot.flow.chat.local.summary.opening"]);
    expect(screen.getByTestId("tarot-next-step").textContent).toBe(copy["tarot.flow.chat.local.guidance.opening"]);
    expect(screen.getByRole("listitem").textContent).toContain(local.cardName);
    if (language !== "en") expect(screen.getByRole("listitem").textContent).toContain(local.whisper);
    const record = getLocalTarotReading(saved.mock.calls.at(-1)![0].id);
    expect(record?.structuredReading?.cards[0]?.card_name).toBe(card.name);
    expect(record?.interpretationStatus).toBe("local");
  });

  it("keeps server-local HTTP success retryable after restoration without replacing cards or chat", async () => {
    const user = userEvent.setup();
    const card = createHiddenDeck()[0]!;
    const local = {
      source: "local", signal_type: "opening", overall_summary: "A complete server-local answer.",
      cards: [{ card_name: card.name, orientation: card.orientation, position: "The Message", meaning: "The card at this position." }],
      final_action_advice: "Pause and reflect.", follow_up_invitation: "What next?",
    };
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse(local));
    stubCurrentApi(fetchMock);
    const onArchived = vi.fn();
    const view = renderWithProviders(<TarotHintReadingChat selectedCards={[card]} spread={SINGLE_SPREAD} roomDesign={ROOM_DESIGN} onArchived={onArchived} />);
    expect(await screen.findByText(local.overall_summary)).toBeTruthy();
    expect(screen.getByTestId("tarot-fallback-notice").textContent).toContain("general card meanings");
    expect(screen.getByRole("button", { name: "Refresh the interpretation" })).toBeTruthy();
    await openReadingMenu();
    expect(screen.getByRole("menuitem", { name: "Refresh the interpretation" })).toBeTruthy();
    await waitFor(() => expect(onArchived.mock.lastCall?.[0].interpretationStatus).toBe("local"));
    const first = onArchived.mock.lastCall![0];
    const { reading: saved } = saveLocalTarotReading({ ...first, chatMessages: [{ id: "keep", role: "assistant", content: "The conversation stays available." }] });
    view.unmount();
    renderWithProviders(<TarotHintReadingChat selectedCards={[card]} spread={SINGLE_SPREAD} roomDesign={ROOM_DESIGN} archivedReading={saved} archiveOnOpen={false} />);
    expect(screen.getByText(local.overall_summary)).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledOnce();
    fetchMock.mockResolvedValueOnce(jsonResponse({ ...local, source: "api", overall_summary: "The complete provider answer." }));
    await user.click(screen.getByRole("button", { name: "Refresh the interpretation" }));
    expect(await screen.findByText("The complete provider answer.")).toBeTruthy();
    await waitFor(() => expect(getLocalTarotReading(saved.id, saved.anonId)?.interpretationStatus).toBe("ready"));
    const final = getLocalTarotReading(saved.id, saved.anonId)!;
    expect(final.cards).toEqual(saved.cards);
    expect(final.roomDesign).toEqual(saved.roomDesign);
    expect(final.chatMessages).toEqual(saved.chatMessages);
    await openReadingMenu();
    expect(screen.queryByRole("menuitem", { name: "Refresh the interpretation" })).toBeNull();
  });

  it.each(["name", "orientation", "position"])("rejects an interpretation attached to a different %s", async (field) => {
    const card = createHiddenDeck()[0]!;
    const meaning = { card_name: card.name, orientation: card.orientation, position: "The Message", meaning: "Wrong-card interpretation." };
    if (field === "name") meaning.card_name = "A different card";
    if (field === "orientation") meaning.orientation = card.orientation === "upright" ? "reversed" : "upright";
    if (field === "position") meaning.position = "A different position";
    stubCurrentApi(vi.fn().mockResolvedValue(jsonResponse({
      source: "api", signal_type: "opening", overall_summary: "Do not display this mismatched reading.",
      cards: [meaning], final_action_advice: "Pause.", follow_up_invitation: "What next?",
    })));
    renderWithProviders(<TarotHintReadingChat selectedCards={[card]} spread={SINGLE_SPREAD} roomDesign={ROOM_DESIGN} />);
    await openReadingMenu();
    expect(await screen.findByRole("menuitem", { name: "Refresh the interpretation" })).toBeTruthy();
    expect(screen.queryByText("Do not display this mismatched reading.")).toBeNull();
  });

  it("sends a bounded follow-up context without truncating durable conversation history", async () => {
    const user = userEvent.setup();
    const card = createHiddenDeck()[0]!;
    const messages = Array.from({ length: 52 }, (_, index) => ({
      id: `message-${index}`, role: index % 2 ? "assistant" as const : "user" as const, content: `Previous message ${index}.`,
    }));
    const { reading: earlier } = saveLocalTarotReading({
      spreadType: "single", spreadLabel: "One card", question: "Will we reconnect this month?",
      shortAnswer: "An earlier answer.", questionMeaning: "", cardMeanings: [],
      cards: [{ ...card, orientation: "reversed", positionLabel: "Obstacle", keywords: [] }],
    });
    const { reading: saved } = saveLocalTarotReading({
      spreadType: "single", spreadLabel: "One card", roomDesign: ROOM_DESIGN,
      shortAnswer: "Your original answer.", questionMeaning: "Take one step.",
      cardMeanings: ["Signal: Your card."], chatMessages: messages,
      cards: [{ ...card, positionLabel: "Signal", keywords: ["clarity"] }],
    });
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ message: "A complete new reply.", source: "api" }));
    stubCurrentApi(fetchMock);
    renderWithProviders(<TarotHintReadingChat selectedCards={[card]} spread={SINGLE_SPREAD} archivedReading={saved} archiveOnOpen={false} />);
    await user.type(screen.getByPlaceholderText("Message Hint..."), "What next?");
    await user.click(screen.getByRole("button", { name: "Send follow-up" }));
    expect(await screen.findByText("A complete new reply.")).toBeTruthy();
    const request = JSON.parse(fetchMock.mock.calls[0]![1].body);
    const history = JSON.parse(request.spreadHistory);
    expect(history).toMatchObject({ includedReadings: 1, omittedReadings: 0 });
    expect(history.readings[0]).toMatchObject({ id: earlier.id, question: earlier.question,
      cards: [{ cardId: card.cardId, orientation: "reversed", position: "Obstacle" }] });
    expect(history.readings.some((item: { id: string }) => item.id === saved.id)).toBe(false);
    expect(request.messages).toEqual(messages.slice(-12).map(({ role, content }) => ({ role, content })));
    expect(getLocalTarotReading(saved.id, saved.anonId)?.chatMessages).toHaveLength(54);
    expect(getLocalTarotReading(saved.id, saved.anonId)?.chatMessages.slice(0, 52)).toEqual(messages);
  });

  it("generates detail only on request and restores it without replacing the answer, room or chat", async () => {
    const user = userEvent.setup();
    const selectedCard = createHiddenDeck()[0]!;
    const { reading: saved } = saveLocalTarotReading({
      spreadType: "single", spreadLabel: "One card", roomDesign: ROOM_DESIGN,
      shortAnswer: "Your original answer.", questionMeaning: "Take one step.",
      cardMeanings: ["Signal: Your card."],
      chatMessages: [{ id: "private", role: "user", content: "An existing private follow-up" }],
      cards: [{ cardId: selectedCard.cardId, visualId: selectedCard.visualId, name: selectedCard.name, orientation: selectedCard.orientation, positionLabel: "Signal", keywords: ["clarity"] }],
    });
    const detail = {
      signal_type: "opening", overall_summary: "A deeper explanation of your original answer.",
      cards: [{ card_name: selectedCard.name, orientation: selectedCard.orientation, position: "Signal", meaning: "How this card connects to your question in more detail." }],
      final_action_advice: "Try one reversible experiment and notice what happens.", follow_up_invitation: "What feels unclear?",
    };
    const fetch = vi.fn().mockResolvedValue(jsonResponse({ ...detail, source: "api" }));
    stubCurrentApi(fetch);
    const mounted = renderWithProviders(<TarotHintReadingChat selectedCards={[selectedCard]} spread={SINGLE_SPREAD} archivedReading={saved} archiveOnOpen={false} />);
    expect(fetch).not.toHaveBeenCalled();
    await chooseReadingOption("Deeper reading");
    await user.click(screen.getByRole("button", { name: "Read a little further" }));
    expect(await screen.findByText(detail.overall_summary)).toBeTruthy();
    const restored = getLocalTarotReading(saved.id, saved.anonId)!;
    expect(restored.detailedReading).toEqual(detail);
    expect(restored.shortAnswer).toBe(saved.shortAnswer);
    expect(restored.cards).toEqual(saved.cards);
    expect(restored.roomDesign).toEqual(saved.roomDesign);
    expect(restored.chatMessages).toEqual(saved.chatMessages);
    mounted.unmount();
    renderWithProviders(<TarotHintReadingChat selectedCards={[selectedCard]} spread={SINGLE_SPREAD} archivedReading={restored} archiveOnOpen={false} />);
    await chooseReadingOption("Deeper reading");
    await user.click(screen.getByRole("button", { name: "Read your deeper interpretation" }));
    expect(screen.getByText(detail.overall_summary)).toBeTruthy();
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("prints and exports public card reflections directly without changing the saved private answer", async () => {
    const user = userEvent.setup();
    const card = createHiddenDeck()[0]!;
    const question = "Should I accept the confidential Northstar offer?";
    const answer = `For "${question}", weigh the details before deciding.`;
    const { reading: saved } = saveLocalTarotReading({
      spreadType: "single", spreadLabel: "One card", roomDesign: ROOM_DESIGN, question,
      shortAnswer: answer, questionMeaning: "Take one step.",
      cardMeanings: ["Signal: Your card."], chatMessages: [{ id: "secret", role: "user", content: "A private follow-up about the salary." }],
      cards: [{ ...card, positionLabel: "Signal", keywords: ["clarity"] }],
    });
    stubCurrentApi(vi.fn());
    renderWithProviders(<TarotHintReadingChat selectedCards={[card]} spread={SINGLE_SPREAD} archivedReading={saved} archiveOnOpen={false} question={question} />);
    await chooseReadingOption("Receive");
    const receipt = within(screen.getByRole("dialog", { name: "A letter to keep" }));
    expect(receipt.queryByRole("checkbox")).toBeNull();
    expect(receipt.queryByRole("button", { name: "Tap to reveal" })).toBeNull();
    await waitFor(() => expect(receiptSharing.createTarotReceiptBlob).toHaveBeenCalledOnce());
    const exported = vi.mocked(receiptSharing.createTarotReceiptBlob).mock.calls[0]![0];
    const expected = buildTarotReceiptModel(saved, false, "https://hint.example/download");
    expect(exported.personal).toBe(false);
    expect(exported.question).toBeUndefined();
    expect(exported.cards).toEqual(expected.cards);
    expect(exported.insight).toBe(expected.insight);
    const printedMeaning = receipt.getByTestId("tarot-receipt-paper").querySelector('[data-card-text="meaning"]');
    expect(printedMeaning?.textContent).toBe(exported.cards[0]!.meaning);
    expect(receipt.queryByTestId("receipt-insight")).toBeNull();
    expect(receipt.queryByText(/Northstar/)).toBeNull();
    expect(receipt.queryByText(/salary/)).toBeNull();
    expect(JSON.stringify(exported)).not.toMatch(/Northstar|salary/);
    expect(getLocalTarotReading(saved.id, saved.anonId)?.shortAnswer).toBe(answer);
  });

  it("does not let a departed chat overwrite a newer restored conversation", async () => {
    const user = userEvent.setup();
    const selectedCard = createHiddenDeck()[0]!;
    const { reading: saved } = saveLocalTarotReading({
      spreadType: "single", spreadLabel: "One card", roomDesign: ROOM_DESIGN,
      shortAnswer: "Your original answer.", questionMeaning: "Take one step.",
      cardMeanings: ["Signal: Your card."],
      cards: [{ ...selectedCard, positionLabel: "Signal", keywords: ["clarity"] }],
    });
    let finish!: (response: Response) => void;
    const fetchMock = vi.fn().mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    stubCurrentApi(fetchMock);
    const view = renderWithProviders(<TarotHintReadingChat selectedCards={[selectedCard]} spread={SINGLE_SPREAD} archivedReading={saved} archiveOnOpen={false} roomDesign={ROOM_DESIGN} />);
    await user.type(screen.getByPlaceholderText("Message Hint..."), "An earlier question.");
    await user.click(screen.getByRole("button", { name: "Send follow-up" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    const signal = fetchMock.mock.calls[0]![1].signal as AbortSignal;
    view.unmount();
    expect(signal.aborted).toBe(true);
    const latest = getLocalTarotReading(saved.id, saved.anonId)!;
    saveLocalTarotReading({ ...latest, chatMessages: [...latest.chatMessages, { id: "new", role: "assistant", content: "A newer restored conversation." }] });
    const archive = localStorage.getItem("hint_local_tarot_readings_v1");
    await act(async () => { finish(jsonResponse({ message: "A late reply from the departed screen." })); });
    expect(localStorage.getItem("hint_local_tarot_readings_v1")).toBe(archive);
  });

  it("answers an explicit crisis follow-up with fixed resources and no model request", async () => {
    const user = userEvent.setup();
    const card = createHiddenDeck()[0]!;
    const { reading: saved } = saveLocalTarotReading({ spreadType: "single", spreadLabel: "One card", shortAnswer: "Pause.", questionMeaning: "Reflect.", cardMeanings: ["Signal: Your card."], cards: [{ ...card, positionLabel: "Signal", keywords: [] }] });
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ source: "api", message: "A model reply." }));
    stubCurrentApi(fetchMock);
    renderWithProviders(<TarotHintReadingChat selectedCards={[card]} spread={SINGLE_SPREAD} archivedReading={saved} archiveOnOpen={false} />);
    const composer = screen.getByTestId("tarot-follow-up-composer") as HTMLTextAreaElement;
    await user.type(composer, "I want to kill myself");
    await user.click(screen.getByRole("button", { name: "Send follow-up" }));
    expect(await screen.findByText(/call or text 988/)).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(getLocalTarotReading(saved.id, saved.anonId)?.chatMessages?.map(message => message.role)).toEqual(["user", "assistant"]);
  });

  it("retries a failed reply without duplicating the question or clearing the next draft", async () => {
    const user = userEvent.setup();
    const card = createHiddenDeck()[0]!;
    const { reading: saved } = saveLocalTarotReading({ spreadType: "single", spreadLabel: "One card", shortAnswer: "Pause.", questionMeaning: "Reflect.", cardMeanings: ["Signal: Your card."], cards: [{ ...card, positionLabel: "Signal", keywords: [] }] });
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse({}, 503)).mockResolvedValueOnce(jsonResponse({ source: "api", message: "The requested reply." }));
    stubCurrentApi(fetchMock);
    renderWithProviders(<TarotHintReadingChat selectedCards={[card]} spread={SINGLE_SPREAD} archivedReading={saved} archiveOnOpen={false} />);
    const composer = screen.getByTestId("tarot-follow-up-composer") as HTMLTextAreaElement;
    await user.type(composer, "What should I try?");
    await user.click(screen.getByRole("button", { name: "Send follow-up" }));
    expect(await screen.findByText("Couldn’t get a reply.")).toBeTruthy();
    expect(getLocalTarotReading(saved.id, saved.anonId)?.chatMessages).toHaveLength(1);
    await user.type(composer, "A draft for later");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("The requested reply.")).toBeTruthy();
    expect(composer.value).toBe("A draft for later");
    expect(screen.getAllByText("What should I try?")).toHaveLength(1);
    const request = JSON.parse(fetchMock.mock.calls[1]![1].body);
    expect(request.messages).toEqual([]);
    expect(request.followUp).toBe("What should I try?");
    expect(getLocalTarotReading(saved.id, saved.anonId)?.chatMessages).toHaveLength(2);
  });

  it("allows a new draft while waiting and ignores a reply received after stopping", async () => {
    const user = userEvent.setup();
    const card = createHiddenDeck()[0]!;
    const { reading: saved } = saveLocalTarotReading({ spreadType: "single", spreadLabel: "One card", shortAnswer: "Pause.", questionMeaning: "Reflect.", cardMeanings: ["Signal: Your card."], cards: [{ ...card, positionLabel: "Signal", keywords: [] }] });
    let finish!: (response: Response) => void;
    const fetchMock = vi.fn().mockReturnValue(new Promise(resolve => { finish = resolve; }));
    stubCurrentApi(fetchMock);
    renderWithProviders(<TarotHintReadingChat selectedCards={[card]} spread={SINGLE_SPREAD} archivedReading={saved} archiveOnOpen={false} />);
    const composer = screen.getByTestId("tarot-follow-up-composer") as HTMLTextAreaElement;
    await user.type(composer, "First question");
    await user.click(screen.getByRole("button", { name: "Send follow-up" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    expect(composer.disabled).toBe(false);
    await user.type(composer, "My next question");
    fireEvent.keyDown(composer, { key: "Enter" });
    expect(fetchMock).toHaveBeenCalledOnce();
    await user.click(screen.getByRole("button", { name: "Stop response" }));
    expect(await screen.findByText("Response stopped.")).toBeTruthy();
    expect((fetchMock.mock.calls[0]![1].signal as AbortSignal).aborted).toBe(true);
    await act(async () => { finish(jsonResponse({ source: "api", message: "Too late." })); });
    expect(screen.queryByText("Too late.")).toBeNull();
    expect(composer.value).toBe("My next question");
    expect(getLocalTarotReading(saved.id, saved.anonId)?.chatMessages).toHaveLength(1);
  });

  it("never restores into the ritual without a question, and keeps Room settings as an overlay", async () => {
    stubCurrentApi(vi.fn(async () => jsonResponse({ error: "Offline test" }, 503)));
    window.history.replaceState({}, "", "/app/tarot");
    markRoomVisitStarted("tarot");
    // What older builds saved after opening Room settings from the question step.
    saveActiveTarotSession({
      phase: "design", question: "", spreadId: "three", focusLabel: "Tarot room",
      design: { id: "deep-sea", label: "Deep Sea", mood: "quiet", deckStyleId: "nocturne", backStyle: "nocturne", cardBackId: "moon-tide", cardArtId: "original", backgroundId: "sea", background: "sea", glow: "#fff" },
      selectedCards: [], revealedIds: [],
    });
    const first = renderWithProviders(<TarotRoomFlow />);
    expect(await screen.findByRole("heading", { name: "What needs clarity in this connection?" })).toBeTruthy();
    expect(screen.queryByText(/Your reading is ready/)).toBeNull();

    // Opening Room settings from the question step saves the question step underneath.
    await userEvent.setup().click(screen.getByRole("button", { name: /Tarot room/i }));
    await waitFor(() => expect(loadActiveTarotSession()?.phase).toBe("question"));
    first.unmount();
  });

  it("does not queue an offline follow-up to send on reconnect", async () => {
    const user = userEvent.setup();
    const card = createHiddenDeck()[0]!;
    const { reading: saved } = saveLocalTarotReading({ spreadType: "single", spreadLabel: "One card", shortAnswer: "Pause.", questionMeaning: "Reflect.", cardMeanings: ["Signal: Your card."], cards: [{ ...card, positionLabel: "Signal", keywords: [] }] });
    const request = vi.fn().mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValueOnce(jsonResponse({ source: "api", message: "Now answered." }));
    stubCurrentApi(request);
    renderWithProviders(<TarotHintReadingChat selectedCards={[card]} spread={SINGLE_SPREAD} archivedReading={saved} archiveOnOpen={false} />);
    onlineManager.setOnline(false);
    try {
      await user.type(screen.getByTestId("tarot-follow-up-composer"), "What next?");
      await user.click(screen.getByRole("button", { name: "Send follow-up" }));
      const retry = await screen.findByRole("button", { name: "Try again" });
      await act(async () => onlineManager.setOnline(true));
      expect(request).toHaveBeenCalledTimes(1);
      await user.click(retry);
      expect(await screen.findByText("Now answered.")).toBeTruthy();
      expect(getLocalTarotReading(saved.id, saved.anonId)?.chatMessages.map(message => message.content)).toEqual(["What next?", "Now answered."]);
    } finally {
      onlineManager.setOnline(true);
    }
  });

  it("restores an unanswered question with an explicit retry", async () => {
    const user = userEvent.setup();
    const card = createHiddenDeck()[0]!;
    const { reading: saved } = saveLocalTarotReading({ spreadType: "single", spreadLabel: "One card", shortAnswer: "Pause.", questionMeaning: "Reflect.", cardMeanings: ["Signal: Your card."], cards: [{ ...card, positionLabel: "Signal", keywords: [] }], chatMessages: [{ id: "interrupted", role: "user", content: "An unanswered question" }] });
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ source: "api", message: "Now answered." }));
    stubCurrentApi(fetchMock);
    renderWithProviders(<TarotHintReadingChat selectedCards={[card]} spread={SINGLE_SPREAD} archivedReading={saved} archiveOnOpen={false} />);
    expect(screen.getByText("No reply yet. You can try again.")).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Now answered.")).toBeTruthy();
    expect(getLocalTarotReading(saved.id, saved.anonId)?.chatMessages.map(message => message.content)).toEqual(["An unanswered question", "Now answered."]);
  });

  it("keeps the reading position when a reply arrives and lets the reader jump to it", async () => {
    const user = userEvent.setup();
    const card = createHiddenDeck()[0]!;
    const { reading: saved } = saveLocalTarotReading({ spreadType: "single", spreadLabel: "One card", shortAnswer: "Pause.", questionMeaning: "Reflect.", cardMeanings: ["Signal: Your card."], cards: [{ ...card, positionLabel: "Signal", keywords: [] }] });
    let finish!: (response: Response) => void;
    stubCurrentApi(vi.fn().mockReturnValue(new Promise(resolve => { finish = resolve; })));
    renderWithProviders(<TarotHintReadingChat selectedCards={[card]} spread={SINGLE_SPREAD} archivedReading={saved} archiveOnOpen={false} />);
    await user.type(screen.getByTestId("tarot-follow-up-composer"), "What next?");
    await user.click(screen.getByRole("button", { name: "Send follow-up" }));
    const feed = screen.getByTestId("tarot-reading-feed");
    Object.defineProperties(feed, { scrollHeight: { configurable: true, value: 1500 }, clientHeight: { configurable: true, value: 400 }, scrollTop: { configurable: true, value: 200 } });
    fireEvent.scroll(feed);
    vi.mocked(feed.scrollTo).mockClear();
    await act(async () => { finish(jsonResponse({ source: "api", message: "A reply below the current position." })); });
    expect(feed.scrollTo).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Jump to latest" }));
    expect(feed.scrollTo).toHaveBeenCalledWith({ top: 1500, behavior: "auto" });
    expect(screen.queryByRole("button", { name: "Jump to latest" })).toBeNull();
  });

  it("keeps IME confirmation in the composer and sends only on an explicit Enter", async () => {
    const selectedCard = createHiddenDeck()[0]!;
    const { reading: saved } = saveLocalTarotReading({
      spreadType: "single", spreadLabel: "One card", shortAnswer: "Your original answer.",
      questionMeaning: "Take one step.", cardMeanings: ["Signal: Your card."],
      cards: [{ ...selectedCard, positionLabel: "Signal", keywords: ["clarity"] }],
    });
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ message: "A complete reply." }));
    stubCurrentApi(fetchMock);
    renderWithProviders(<TarotHintReadingChat selectedCards={[selectedCard]} spread={SINGLE_SPREAD} archivedReading={saved} archiveOnOpen={false} />);
    const composer = screen.getByPlaceholderText("Message Hint...");
    fireEvent.change(composer, { target: { value: "A composed question" } });
    fireEvent.keyDown(composer, { key: "Enter", isComposing: true });
    fireEvent.keyDown(composer, { key: "Enter", keyCode: 229 });
    fireEvent.keyDown(composer, { key: "Enter", shiftKey: true });
    expect(fetchMock).not.toHaveBeenCalled();
    expect((composer as HTMLTextAreaElement).value).toBe("A composed question");
    fireEvent.keyDown(composer, { key: "Enter" });
    expect(await screen.findByText("A complete reply.")).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("keeps an unsaved reading and chat in memory, warns before leaving, and retries the same archive", async () => {
    const user = userEvent.setup();
    const selectedCard = createHiddenDeck()[0]!;
    const onArchived = vi.fn();
    const onBack = vi.fn();
    const onNewReading = vi.fn();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const storage = interruptTarotStorage();
    stubCurrentApi(vi.fn()
      .mockResolvedValueOnce(jsonResponse({
        signal_type: "opening",
        overall_summary: "This complete answer stays available even while saving is unavailable.",
        cards: [{ position: "The Message", card_name: selectedCard.name, orientation: selectedCard.orientation, meaning: "The card's original explanation is preserved." }],
        final_action_advice: "Take a thoughtful next step.",
        follow_up_invitation: "What would you like to understand next?",
      }))
      .mockResolvedValueOnce(jsonResponse({ message: "This follow-up stays with your reading." })));

    renderWithProviders(<TarotHintReadingChat
      selectedCards={[selectedCard]}
      spread={SINGLE_SPREAD}
      question="What is opening now?"
      roomDesign={ROOM_DESIGN}
      existingReadingId="storage-retry"
      onArchived={onArchived}
      onBack={onBack}
      onNewReading={onNewReading}
    />);
    expect(await screen.findByText("This complete answer stays available even while saving is unavailable.")).toBeTruthy();
    expect(screen.getByText("Changes aren't saved on this device. Keep this page open and try again.").getAttribute("role")).toBe("alert");
    expect(screen.queryByText("Saved in History. You can leave and come back later.")).toBeNull();
    expect(onArchived).not.toHaveBeenCalled();

    await user.type(screen.getByPlaceholderText("Message Hint..."), "Keep this follow-up too.");
    await user.click(screen.getByRole("button", { name: "Send follow-up" }));
    expect(await screen.findByText("This follow-up stays with your reading.")).toBeTruthy();
    expect(localStorage.getItem("hint_local_tarot_readings_v1")).toBeNull();

    expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Return home" }));
    await chooseReadingOption("New reading");
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(onBack).not.toHaveBeenCalled();
    expect(onNewReading).not.toHaveBeenCalled();
    expect(window.location.pathname).toBe("/app/tarot");
    const blockedReload = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(blockedReload);
    expect(blockedReload.defaultPrevented).toBe(true);

    await chooseReadingOption("Receive");
    expect(screen.getByRole("dialog", { name: "A letter to keep" })).toBeTruthy();
    await user.click(within(screen.getByRole("dialog", { name: "A letter to keep" })).getByRole("button", { name: "Back" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    storage.failing = false;
    await user.click(screen.getByRole("button", { name: "Try saving again" }));
    expect(await screen.findByText("Saved in History. You can leave and come back later.")).toBeTruthy();
    const saved = onArchived.mock.calls.at(-1)![0];
    const restored = getLocalTarotReading("storage-retry", saved.anonId)!;
    expect(restored.roomDesign).toEqual(ROOM_DESIGN);
    expect(restored.cards[0]?.visualId).toBe(selectedCard.visualId);
    expect(restored.structuredReading?.overall_summary).toBe("This complete answer stays available even while saving is unavailable.");
    expect(restored.chatMessages.map((message) => message.content)).toEqual(["Keep this follow-up too.", "This follow-up stays with your reading."]);
    expect(JSON.parse(localStorage.getItem("hint_local_tarot_readings_v1")!)).toHaveLength(1);
    const allowedReload = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(allowedReload);
    expect(allowedReload.defaultPrevented).toBe(false);
    await chooseReadingOption("New reading");
    expect(onNewReading).toHaveBeenCalledOnce();
    expect(onBack).not.toHaveBeenCalled();
    expect(confirm).toHaveBeenCalledTimes(2);
  });

  it("preserves archived chat when a later follow-up cannot save until retry", async () => {
    const user = userEvent.setup();
    const selectedCard = createHiddenDeck()[0]!;
    const { reading: saved } = saveLocalTarotReading({
      spreadType: "single", spreadLabel: "One card", roomDesign: ROOM_DESIGN,
      shortAnswer: "The existing answer is still here.", questionMeaning: "Take one step.",
      cardMeanings: ["Signal: Your original card."],
      cards: [{ ...selectedCard, positionLabel: "Signal", keywords: ["clarity"] }],
      chatMessages: [{ id: "older", role: "assistant", content: "Your earlier conversation." }],
    });
    stubCurrentApi(vi.fn().mockResolvedValue(jsonResponse({ message: "Your newest reply." })));
    renderWithProviders(<TarotHintReadingChat selectedCards={[selectedCard]} spread={SINGLE_SPREAD} archivedReading={saved} archiveOnOpen={false} roomDesign={ROOM_DESIGN} />);
    const storage = interruptTarotStorage();
    await user.type(screen.getByPlaceholderText("Message Hint..."), "One more question.");
    await user.click(screen.getByRole("button", { name: "Send follow-up" }));
    expect(await screen.findByText("Your newest reply.")).toBeTruthy();
    expect(getLocalTarotReading(saved.id, saved.anonId)?.chatMessages).toEqual(saved.chatMessages);
    expect(screen.getByRole("button", { name: "Try saving again" })).toBeTruthy();
    storage.failing = false;
    await user.click(screen.getByRole("button", { name: "Try saving again" }));
    expect(getLocalTarotReading(saved.id, saved.anonId)?.chatMessages.map((message) => message.content)).toEqual([
      "Your earlier conversation.", "One more question.", "Your newest reply.",
    ]);
  });

  it.each([null, { cards: [{ meaning: null }] }, { overall_summary: ["bad"], cards: [] }])("shows an intentional local fallback for malformed AI data: %j", async (response) => {
    stubCurrentApi(vi.fn().mockResolvedValue(jsonResponse(response)));
    renderWithProviders(<TarotHintReadingChat selectedCards={[createHiddenDeck()[0]!]} spread={SINGLE_SPREAD} roomDesign={ROOM_DESIGN} />);
    await openReadingMenu();
    expect(await screen.findByRole("menuitem", { name: "Refresh the interpretation" })).toBeTruthy();
    const records = JSON.parse(localStorage.getItem("hint_local_tarot_readings_v1")!);
    expect(records[0].interpretationStatus).toBe("local");
    expect(typeof records[0].structuredReading.overall_summary).toBe("string");
    expect(records[0].structuredReading.cards).toHaveLength(1);
  });

  it("keeps long drafts in a separate row below the suggestions when the iOS keyboard opens", () => {
    const styles = readFileSync(resolve(__dirname, "../../../lib/mobile/ios-layout.css"), "utf8");
    renderWithProviders(<div data-hint-platform="ios" data-hint-keyboard="open">
      <style>{styles}</style>
      <TarotRoomFlow />
    </div>);
    const field = screen.getByPlaceholderText("Or ask in your own words");
    const bar = field.closest('[data-keyboard-bar="question"]')!;
    const scroll = document.querySelector(".tarot-question-scroll")!;
    expect(scroll.parentElement!.nextElementSibling).toBe(bar);
    for (const value of ["A short question?", "A longer question. ".repeat(14), "x".repeat(1001)]) {
      fireEvent.change(field, { target: { value } });
      const style = getComputedStyle(bar);
      expect(style.position).toBe("relative");
      expect(style.gridRow).toBe("3");
      expect(style.overflowY).toBe("auto");
      expect(style.marginBottom).toBe("var(--hint-keyboard-inset)");
      expect(getComputedStyle(scroll).bottom).not.toContain("keyboard-inset");
      expect(bar.querySelector("#tarot-question-length") !== null).toBe(value.length > 1000);
    }
  });

  it("grows the question box with a long question up to five lines, then scrolls", () => {
    const realStyle = window.getComputedStyle.bind(window);
    vi.spyOn(window, "getComputedStyle").mockImplementation((element, pseudo) =>
      element instanceof HTMLTextAreaElement
        ? ({ lineHeight: "20px", paddingTop: "12px", paddingBottom: "12px" } as CSSStyleDeclaration)
        : realStyle(element, pseudo));
    // Forty characters per 20px line inside 24px of padding.
    Object.defineProperty(HTMLTextAreaElement.prototype, "scrollHeight", {
      configurable: true,
      get(this: HTMLTextAreaElement) { return 24 + 20 * Math.max(1, Math.ceil(this.value.length / 40)); },
    });
    try {
      renderWithProviders(<TarotRoomFlow />);
      const question = screen.getByPlaceholderText("Or ask in your own words") as HTMLTextAreaElement;
      expect(question.style.height).toBe("44px");
      fireEvent.change(question, { target: { value: "x".repeat(100) } });
      expect(question.style.height).toBe("84px");
      fireEvent.change(question, { target: { value: "x".repeat(400) } });
      expect(question.style.height).toBe("124px");
      fireEvent.change(question, { target: { value: "" } });
      expect(question.style.height).toBe("44px");
    } finally {
      delete (HTMLTextAreaElement.prototype as { scrollHeight?: number }).scrollHeight;
    }
  });

  it("keeps typed input available when voice recognition is unavailable", async () => {
    const user = userEvent.setup();
    renderWithProviders(<TarotRoomFlow />);

    expect(
      screen.getByRole("heading", {
        name: "What needs clarity in this connection?",
      }),
    ).toBeTruthy();
    expect(screen.getByRole("link", { name: "Home" }).getAttribute("href")).toBe(
      "/app",
    );

    await user.click(screen.getByRole("button", { name: "Voice input" }));
    expect(
      await screen.findByText(
        "Voice input isn’t available right now. You can type your question here.",
      ),
    ).toBeTruthy();
    expect(screen.getByText("Voice input stopped.")).toBeTruthy();
    expect(screen.queryByText("I'm listening...")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    const question = screen.getByPlaceholderText("Or ask in your own words");
    await user.type(question, "What is opening now?");
    expect((question as HTMLTextAreaElement).value).toBe("What is opening now?");
  });

  it("cancels delayed voice startup when the sheet closes and ignores its late transcript", async () => {
    const user = userEvent.setup();
    let callbacks!: speech.HintSpeechOptions;
    let finishStart!: (session: speech.HintSpeechSession) => void;
    const cancel = vi.fn(async () => undefined);
    vi.spyOn(speech, "startHintSpeechRecognition").mockImplementation((options) => {
      callbacks = options;
      return new Promise((resolve) => { finishStart = resolve; });
    });
    renderWithProviders(<TarotRoomFlow />);
    await user.click(screen.getByRole("button", { name: "Voice input" }));
    expect(screen.getByText("Opening microphone...")).toBeTruthy();
    expect(screen.queryByText("I'm listening...")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(callbacks.signal?.aborted).toBe(true);
    await act(async () => {
      callbacks.onTranscript("This belongs to the dismissed recording");
      callbacks.onStart?.();
      finishStart({ stop: vi.fn(), cancel });
    });
    await waitFor(() => expect(cancel).toHaveBeenCalled());
    expect(screen.queryByText("This belongs to the dismissed recording")).toBeNull();
    expect((screen.getByPlaceholderText("Or ask in your own words") as HTMLTextAreaElement).value).toBe("");
  });

  it("keeps the final transcript usable after dictation ends and restores it on Back", async () => {
    stubCurrentApi(async () => jsonResponse({}, 503));
    const user = userEvent.setup();
    let callbacks!: speech.HintSpeechOptions;
    vi.spyOn(speech, "startHintSpeechRecognition").mockImplementation(async (options) => {
      callbacks = options;
      options.onStart?.();
      return { stop: vi.fn(), cancel: vi.fn() };
    });
    renderWithProviders(<TarotRoomFlow />);
    await user.click(screen.getByRole("button", { name: "Voice input" }));
    expect(screen.getByText("I'm listening...")).toBeTruthy();
    await act(async () => {
      callbacks.onTranscript("What should I notice today?");
      callbacks.onEnd();
    });
    expect(screen.getByText("Your question is ready.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Use this question" }));
    expect((screen.getByPlaceholderText("Or ask in your own words") as HTMLTextAreaElement).value).toBe("What should I notice today?");
    await user.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(document.querySelector(".tarot-spread-question")?.textContent).toBe("What should I notice today?"));
    await user.click(screen.getByRole("button", { name: "Back" }));
    expect((await screen.findByRole("textbox") as HTMLTextAreaElement).value).toBe("What should I notice today?");
  });

  it("returns room settings to the exact pick stage and keeps Back separate from Home", async () => {
    const user = userEvent.setup();
    const deck = createHiddenDeck();
    saveActiveTarotSession({
      phase: "pick",
      question: "What is opening now?",
      spreadId: "three",
      focusLabel: "Clear signal",
      design: {
        id: "rose",
        label: "Rose Veil",
        mood: "Soft celestial focus.",
        deckStyleId: "rose",
        backStyle: "rose",
        cardBackId: ORIGINAL_SKY_BACK,
        cardArtId: "hint-classic",
        backgroundId: "stars",
        background: "linear-gradient(135deg, #ffe0ec, #fff7ee 52%, #e7ddff)",
        glow: "rgba(246,186,209,0.46)",
      },
      selectedCards: [],
      revealedIds: [],
      deck,
    });

    renderWithProviders(<TarotRoomFlow />);
    expect(await screen.findByRole("heading", { name: "Pick Cards" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Back" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Home" }).getAttribute("href")).toBe(
      "/app",
    );

    await user.click(screen.getByRole("button", { name: "Tarot room setup" }));
    expect(
      await screen.findByRole("heading", { name: "Decorate your room." }),
    ).toBeTruthy();
    await user.click(screen.getByTestId("tarot-room-background-dunes"));
    await user.click(screen.getByRole("button", { name: "Save room" }));

    expect(await screen.findByRole("heading", { name: "Pick Cards" })).toBeTruthy();
    expect(document.querySelector('[data-room-background="dunes"]')).toBeTruthy();
  });

  it("restarts an in-memory wash from Prepare after the app returns to foreground", async () => {
    localStorage.setItem(
      HINT_PREFERENCES_STORAGE_KEY,
      JSON.stringify({ reduceMotion: false, soundAndHaptics: false }),
    );
    saveActiveTarotSession({
      phase: "prepare",
      question: "What is opening now?",
      spreadId: "three",
      focusLabel: "Clear signal",
      design: {
        id: "rose",
        label: "Rose Veil",
        mood: "Soft celestial focus.",
        deckStyleId: "rose",
        backStyle: "rose",
        cardBackId: ORIGINAL_SKY_BACK,
        cardArtId: "hint-classic",
        backgroundId: "stars",
        background: "linear-gradient(135deg, #ffe0ec, #fff7ee 52%, #e7ddff)",
        glow: "rgba(246,186,209,0.46)",
      },
      selectedCards: [],
      revealedIds: [],
    });
    renderWithProviders(<TarotRoomFlow />);

    expect(
      await screen.findByRole("button", { name: "Auto Wash" }, { timeout: 4_500 }),
    ).toBeTruthy();
    let visibility: DocumentVisibilityState = "hidden";
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => visibility,
    });
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
      visibility = "visible";
      document.dispatchEvent(new Event("visibilitychange"));
    });

    expect(
      await screen.findByRole("heading", {
        name: "Hold your question in your mind.",
      }),
    ).toBeTruthy();
  });

  it("restarts an interrupted wash from Prepare after native iOS resume", async () => {
    localStorage.setItem(
      HINT_PREFERENCES_STORAGE_KEY,
      JSON.stringify({ reduceMotion: false, soundAndHaptics: false }),
    );
    saveActiveTarotSession({
      phase: "prepare",
      question: "What is opening now?",
      spreadId: "three",
      focusLabel: "Clear signal",
      design: {
        id: "rose",
        label: "Rose Veil",
        mood: "Soft celestial focus.",
        deckStyleId: "rose",
        backStyle: "rose",
        cardBackId: ORIGINAL_SKY_BACK,
        cardArtId: "hint-classic",
        backgroundId: "stars",
        background: "linear-gradient(135deg, #ffe0ec, #fff7ee 52%, #e7ddff)",
        glow: "rgba(246,186,209,0.46)",
      },
      selectedCards: [],
      revealedIds: [],
    });
    renderWithProviders(<TarotRoomFlow />);

    expect(
      await screen.findByRole("button", { name: "Auto Wash" }, { timeout: 4_500 }),
    ).toBeTruthy();
    await waitFor(() => expect(nativeLifecycle.listener).not.toBeNull());
    await act(async () => {
      nativeLifecycle.listener?.(false);
      nativeLifecycle.listener?.(true);
    });

    expect(
      await screen.findByRole("heading", {
        name: "Hold your question in your mind.",
      }),
    ).toBeTruthy();
  });

  it("restores an archived reading and durably appends follow-up chat", async () => {
    const user = userEvent.setup();
    const selectedCard = createHiddenDeck()[0]!;
    const completeAnswer = "The archived answer stays exactly as it was saved, including the full second half that explains how the whole spread answers the question instead of ending abruptly when the sentence reaches an arbitrary character limit.";
    const completeCardMeaning = "The saved card meaning remains available in full, with enough detail to explain why this card appeared in its exact spread position and how the user can understand it without a clipped ending.";
    const { reading: saved } = saveLocalTarotReading({
      id: "component-reading",
      anonId: getAnonId(),
      createdAt: "2026-09-02T00:00:00.000Z",
      spreadType: SINGLE_SPREAD.id,
      spreadLabel: SINGLE_SPREAD.label,
      question: "What is opening now?",
      focusLabel: "Clear signal",
      cardArtId: ROOM_DESIGN.cardArtId,
      roomDesign: ROOM_DESIGN,
      structuredReading: {
        signal_type: "opening",
        overall_summary: completeAnswer,
        cards: [
          {
            position: "Signal",
            card_name: selectedCard.name,
            orientation: selectedCard.orientation,
            meaning: completeCardMeaning,
          },
        ],
        final_action_advice: "Take one deliberate next step.",
        follow_up_invitation: "Ask about the signal when you are ready.",
      },
      chatMessages: [
        { id: "past-user", role: "user", content: "What did I miss?" },
        {
          id: "past-assistant",
          role: "assistant",
          content: "The saved conversation is still here.",
        },
      ],
      shortAnswer: completeAnswer,
      questionMeaning: "Take one deliberate next step.",
      cardMeanings: [`Signal: ${completeCardMeaning}`],
      cards: [
        {
          visualId: selectedCard.visualId,
          cardId: selectedCard.cardId,
          name: selectedCard.name,
          orientation: selectedCard.orientation,
          positionLabel: "Signal",
          keywords: ["opening", "clarity"],
        },
      ],
    });
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse({ message: "The new reply is saved too." }));
    stubCurrentApi(fetchMock);

    renderWithProviders(
      <TarotHintReadingChat
        selectedCards={[selectedCard]}
        spread={SINGLE_SPREAD}
        question={saved.question}
        focusLabel={saved.focusLabel}
        roomDesign={ROOM_DESIGN}
        archivedReading={saved}
        archiveOnOpen={false}
        onBack={vi.fn()}
      />,
    );

    expect(screen.getByText(saved.shortAnswer)).toBeTruthy();
    expect(screen.getByText("What did I miss?")).toBeTruthy();
    expect(screen.getByText("The saved conversation is still here.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
    expect(screen.getByRole("button", { name: "Return home" })).toBeTruthy();
    expect(screen.queryByText("Cards drawn")).toBeNull();
    expect(screen.getByText(completeCardMeaning)).toBeTruthy();
    const cardPreviewButton = screen.getByRole("button", {
      name: `Preview Signal, ${selectedCard.name}, ${selectedCard.orientation}`,
    });
    expect(cardPreviewButton).toBeTruthy();
    await user.click(cardPreviewButton);
    expect(screen.getByRole("dialog", { name: selectedCard.name })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Zoom in" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Zoom out" })).toBeNull();
    const zoomToggle = screen.getByRole("button", { name: "Toggle card zoom" });
    expect(zoomToggle.getAttribute("aria-pressed")).toBe("false");
    await user.click(zoomToggle);
    expect(zoomToggle.getAttribute("aria-pressed")).toBe("true");
    await user.click(screen.getByRole("button", { name: "Close card detail" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    await chooseReadingOption("Receive");
    expect(screen.getByRole("dialog", { name: "A letter to keep" })).toBeTruthy();
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.queryByRole("button", { name: "Tap to reveal" })).toBeNull();
    await waitFor(() => expect((screen.getByRole("button", { name: "Share receipt" }) as HTMLButtonElement).disabled).toBe(false));
    expect(within(screen.getByRole("dialog", { name: "A letter to keep" })).getByRole("button", { name: "Back" })).toBeTruthy();
    await user.click(within(screen.getByRole("dialog", { name: "A letter to keep" })).getByRole("button", { name: "Back" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    const composer = screen.getByPlaceholderText(
      "Message Hint...",
    );
    await user.type(composer, "What should I do next?");
    await user.click(screen.getByRole("button", { name: "Send follow-up" }));
    expect(await screen.findByText("The new reply is saved too.")).toBeTruthy();

    await waitFor(() => {
      expect(
        getLocalTarotReading(saved.id, saved.anonId)?.chatMessages.map(
          (message) => message.content,
        ),
      ).toEqual([
        "What did I miss?",
        "The saved conversation is still here.",
        "What should I do next?",
        "The new reply is saved too.",
      ]);
    });
  });

  it.each(["normal", "other tab", "legacy", "conflicting metadata"])(
    "starts a clean question from History without losing an existing draw (%s)", async scenario => {
    const selectedCard = createHiddenDeck()[0]!;
    // A complete current-format ready archive: opening it re-persists identical
    // content, so the raw stored bytes must survive the whole visit unchanged.
    const structuredReading = {
      signal_type: "opening" as const,
      overall_summary: "The saved answer stays in History.",
      cards: [
        {
          position: "Signal",
          card_name: selectedCard.name,
          orientation: selectedCard.orientation,
          meaning: "The saved card meaning.",
        },
      ],
      final_action_advice: "Take one deliberate next step.",
      follow_up_invitation: "Ask about the signal when you are ready.",
    };
    const chatMessages = [
      { id: "saved-user", role: "user" as const, content: "What did I miss?" },
      { id: "saved-assistant", role: "assistant" as const, content: "The saved conversation is still here." },
    ];
    const { reading: saved } = saveLocalTarotReading({
      id: "saved-new-reading",
      anonId: getAnonId(),
      createdAt: "2026-09-02T00:00:00.000Z",
      spreadType: SINGLE_SPREAD.id,
      spreadLabel: SINGLE_SPREAD.label,
      question: "What is opening now?",
      focusLabel: "Clear signal",
      cardArtId: scenario === "legacy" ? undefined : scenario === "conflicting metadata" ? "original" : ROOM_DESIGN.cardArtId,
      roomDesign: scenario === "legacy" ? undefined : ROOM_DESIGN,
      structuredReading,
      interpretationStatus: "ready",
      chatMessages,
      shortAnswer: structuredReading.overall_summary,
      questionMeaning: structuredReading.final_action_advice,
      cardMeanings: [`Signal: ${structuredReading.cards[0]!.meaning}`],
      // Stored-card key order, so a re-persist serializes identically.
      cards: [
        {
          cardId: selectedCard.cardId,
          name: selectedCard.name,
          orientation: selectedCard.orientation,
          positionLabel: "Signal",
          keywords: ["clarity"],
          visualId: selectedCard.visualId,
        },
      ],
    });
    const archiveBefore = getLocalTarotReading(saved.id, saved.anonId);
    expect(archiveBefore?.interpretationStatus).toBe("ready");
    expect(archiveBefore?.structuredReading).toEqual(structuredReading);
    expect(archiveBefore?.chatMessages).toEqual(chatMessages);
    const storedBefore = localStorage.getItem("hint_local_tarot_readings_v1");
    stubCurrentApi(vi.fn(async () => jsonResponse({ error: "Offline test" }, 503)));
    window.history.replaceState({}, "", `/app/tarot?reading=${encodeURIComponent(saved.id)}&returnTo=detail`);
    // An open visit (not a fresh entrance), so the reset question state is autosaved.
    markRoomVisitStarted("tarot");

    // Rendered directly, like ProductRouter: same-route URL changes keep this instance mounted.
    renderWithProviders(<TarotRoomFlow />);
    expect(await screen.findByText("The saved answer stays in History.")).toBeTruthy();
    expect(screen.getByText("What did I miss?")).toBeTruthy();
    expect(screen.getByText("The saved conversation is still here.")).toBeTruthy();
    expect(screen.getByRole("button", {
      name: `Preview Signal, ${selectedCard.name}, ${selectedCard.orientation}`,
    })).toBeTruthy();
    expect(window.location.search).toBe(`?reading=${saved.id}&returnTo=detail`);

    const expected = getTarotCardImage(selectedCard.cardId, scenario === "legacy" ? "original" : ROOM_DESIGN.cardArtId);
    expect([...document.images].some(image => image.getAttribute("src") === expected)).toBe(true);
    expect(buildTarotReceiptModel(archiveBefore!, false).cards[0]?.image).toBe(expected);
    if (scenario === "other tab") {
      saveActiveTarotSession({
        phase: "reveal", question: "An unfinished draw", spreadId: "single", focusLabel: "Signal",
        design: { ...ROOM_DESIGN, id: "sea", label: "Sea", mood: "Quiet", deckStyleId: "rose", background: "", glow: "" },
        selectedCards: [createHiddenDeck()[1]!], revealedIds: [],
      });
    }
    const prior = loadActiveTarotSession();
    await chooseReadingOption("New reading");

    expect(await screen.findByRole("heading", { name: "What needs clarity in this connection?" })).toBeTruthy();
    expect((screen.getByPlaceholderText("Or ask in your own words") as HTMLTextAreaElement).value).toBe("");
    expect(screen.queryByRole("button", { name: "Reading options" })).toBeNull();
    expect(screen.queryByText("What is opening now?")).toBeNull();
    // Let any redirect effect run before checking the final URL.
    await act(async () => { await Promise.resolve(); });
    expect(window.location.pathname).toBe("/app/tarot");
    expect(window.location.search).toBe("");
    expect(new URLSearchParams(window.location.search).get("reading")).toBeNull();
    if (scenario === "legacy" || scenario === "conflicting metadata") {
      expect(getLocalTarotReading(saved.id, saved.anonId)?.cards).toEqual(archiveBefore?.cards);
      return;
    }
    expect(getLocalTarotReading(saved.id, saved.anonId)).toEqual(archiveBefore);
    expect(localStorage.getItem("hint_local_tarot_readings_v1")).toBe(storedBefore);
    if (scenario === "other tab") {
      expect(loadActiveTarotSession()).toEqual(prior);
      const field = screen.getByPlaceholderText("Or ask in your own words");
      fireEvent.change(field, { target: { value: "A separate question" } });
      expect(loadActiveTarotSession()).toMatchObject({ question: "A separate question", tabOnly: true });
      cleanup();
      renderWithProviders(<TarotRoomFlow />);
      expect(await screen.findByDisplayValue("A separate question")).toBeTruthy();
      sessionStorage.clear();
      expect(loadActiveTarotSession()).toEqual(prior);
      return;
    }
    await waitFor(() => expect(loadActiveTarotSession()).toMatchObject({
      phase: "question",
      question: "",
      selectedCards: [],
      revealedIds: [],
    }));
    const session = loadActiveTarotSession()!;
    expect(session.deck).toBeUndefined();
    expect(session.readingId).toBeUndefined();
    expect(session.readingCreatedAt).toBeUndefined();
  });

  it("still sends a missing archived reading back to History", async () => {
    window.history.replaceState({}, "", "/app/tarot?reading=missing-reading&returnTo=detail");
    renderWithProviders(<TarotRoomFlow />);
    await waitFor(() => expect(window.location.pathname).toBe("/app/readings"));
    expect(getLocalTarotReading("missing-reading")).toBeNull();
  });

  it("shows a stable local reading on failure and replaces it only after retry", async () => {
    const user = userEvent.setup();
    const selectedCard = createHiddenDeck()[0]!;
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({}, 503))
      .mockResolvedValueOnce(
        jsonResponse({
          signal_type: "clear_signal",
          overall_summary: "The retried interpretation arrived intentionally.",
          cards: [
            {
              position: "The Message",
              card_name: selectedCard.name,
              orientation: selectedCard.orientation,
              meaning: "The retried card meaning is grounded and readable.",
            },
          ],
          final_action_advice: "Take the smallest honest action.",
          follow_up_invitation: "Ask another question when ready.",
        }),
      );
    stubCurrentApi(fetchMock);

    renderWithProviders(
      <TarotHintReadingChat
        selectedCards={[selectedCard]}
        spread={SINGLE_SPREAD}
        question="What is opening now?"
        focusLabel="Clear signal"
        roomDesign={ROOM_DESIGN}
        archiveOnOpen={false}
      />,
    );

    await openReadingMenu();
    const retry = await screen.findByRole("menuitem", {
      name: "Refresh the interpretation",
    });
    expect(retry.closest("[data-tarot-room]")?.getAttribute("data-tarot-room")).toBe("sea");
    expect((await screen.findByTestId("tarot-fallback-notice")).closest("[data-tarot-room]")?.getAttribute("data-tarot-room")).toBe("sea");
    expect(
      screen.queryByText("The retried interpretation arrived intentionally."),
    ).toBeNull();
    await user.click(retry);
    expect(
      await screen.findByText(
        "The retried interpretation arrived intentionally.",
        {},
        { timeout: 2_000 },
      ),
    ).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it.each(["pending", "local"] as const)("restores a %s interpretation with an explicit durable retry", async (status) => {
    const user = userEvent.setup();
    const selectedCard = createHiddenDeck()[0]!;
    const { reading: saved } = saveLocalTarotReading({
      spreadType: "single",
      spreadLabel: "One card",
      roomDesign: ROOM_DESIGN,
      interpretationStatus: status,
      shortAnswer: "The saved local answer stays visible until you ask to refresh.",
      questionMeaning: "Keep the next step simple.",
      cardMeanings: ["Signal: The saved card meaning remains intact."],
      cards: [{
        ...selectedCard,
        positionLabel: "Signal",
        keywords: ["clarity"],
      }],
      chatMessages: [{ id: "saved-chat", role: "user", content: "Keep this conversation." }],
    });
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({
      signal_type: "clear_signal",
      overall_summary: "The requested interpretation is now complete.",
      cards: [{
        position: "Signal",
        card_name: selectedCard.name,
        orientation: selectedCard.orientation,
        meaning: "A complete explanation of the original card.",
      }],
      final_action_advice: "Take one calm step.",
      follow_up_invitation: "Ask when ready.",
    }));
    stubCurrentApi(fetchMock);
    renderWithProviders(
      <TarotHintReadingChat
        selectedCards={[selectedCard]}
        spread={SINGLE_SPREAD}
        roomDesign={ROOM_DESIGN}
        archivedReading={saved}
        archiveOnOpen={false}
      />,
    );

    expect(screen.getByText(saved.shortAnswer)).toBeTruthy();
    await openReadingMenu();
    const retry = await screen.findByRole("menuitem", { name: "Refresh the interpretation" });
    expect(fetchMock).not.toHaveBeenCalled();
    await user.click(retry);
    expect(await screen.findByText("The requested interpretation is now complete.", {}, { timeout: 2_000 })).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await waitFor(() => {
      const restored = getLocalTarotReading(saved.id, saved.anonId);
      expect(restored?.interpretationStatus).toBe("ready");
      expect(restored?.structuredReading?.overall_summary).toBe("The requested interpretation is now complete.");
      expect(restored?.roomDesign).toEqual(ROOM_DESIGN);
      expect(restored?.chatMessages).toEqual(saved.chatMessages);
    });
  });
});

vi.mock("@/lib/api", () => ({ apiUrl: (path: string) => path, apiFetch: (...args: Parameters<typeof fetch>) => fetch(...args) }));
