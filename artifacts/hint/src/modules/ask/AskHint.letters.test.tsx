// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { markRoomVisitClosed, markRoomVisitStarted } from "../../components/app/roomVisits";
import { LanguageProvider, TRANSLATIONS, type HintLanguage } from "../../lib/i18n";
import { textDraftKey, writeTextDraft } from "../../lib/textDraft";
import type { HintSpeechOptions } from "../../lib/speechRecognition";
import { AskHint } from "./AskHint";
import { listAskHistory } from "./askHistory";

const { send, play, listen } = vi.hoisted(() => ({ send: vi.fn(), play: vi.fn(), listen: vi.fn() }));
vi.mock("@workspace/api-client-react", () => ({ sendAmbientChatMessage: send }));
vi.mock("../../lib/identity", () => ({ getAnonId: () => "letters" }));
vi.mock("../../lib/speechRecognition", () => ({ startHintSpeechRecognition: listen }));
vi.mock("../../lib/mobile/appLifecycle", () => ({ addNativeAppStateListener: async () => async () => undefined }));
vi.mock("../../lib/motionPolicy", () => ({ useMotionPolicy: () => ({ reduced: true, pageVisible: true }) }));
vi.mock("../tarot/logic/useTarotSpeechPlayback", () => ({ useTarotSpeechPlayback: () => ({ id: null, status: "idle", stop: vi.fn(), play }) }));
vi.mock("../../components/mascot/HintGuide", () => ({
  useHintGuideEnabled: () => true, HintGuideSlot: () => <div data-testid="guide" />,
}));

const previousScroll = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollTo");
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  markRoomVisitStarted("ask");
  window.history.replaceState(null, "", "/app/ask");
  Object.defineProperty(HTMLElement.prototype, "scrollTo", { configurable: true, value: vi.fn() });
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  send.mockReset();
  play.mockReset();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  if (previousScroll) Object.defineProperty(HTMLElement.prototype, "scrollTo", previousScroll);
  else delete (HTMLElement.prototype as Partial<HTMLElement>).scrollTo;
});

function openAsk(language: HintLanguage = "en") {
  return render(<LanguageProvider initialLanguage={language}><AskHint /></LanguageProvider>);
}
const labels = TRANSLATIONS.en;
const button = (name: string) => screen.getByRole("button", { name });
async function write(question: string) {
  fireEvent.change(screen.getByRole("textbox"), { target: { value: question } });
  await act(async () => fireEvent.click(button(labels["common.send"]!)));
}

it.each(["en", "zh", "es", "ja", "ko"] as const)("keeps the %s invitation and starter actions on the sky", language => {
  const { container } = openAsk(language);
  const copy = TRANSLATIONS[language];
  const heading = screen.getByRole("heading", { level: 1 });
  expect(heading.textContent).toBe(copy["ask.title"]);
  expect(heading.querySelector("em")?.textContent).toBe(copy["ask.titleAccent"]);
  expect(heading.parentElement).toBe(screen.getByTestId("guide").parentElement);
  expect(screen.getByRole("textbox")).toHaveProperty("placeholder", copy["ask.placeholder"]);
  expect(container.querySelector("details, summary, .ask-starters svg, .underline")).toBeNull();
  expect(container.querySelectorAll(".ask-starters button")).toHaveLength(3);
  for (const n of [1, 2, 3]) {
    const starter = copy[`ask.starter.${n}`]!;
    fireEvent.click(button(starter));
    expect(document.activeElement).toBe(screen.getByRole("textbox"));
    expect(screen.getByRole("textbox")).toHaveProperty("value", starter);
  }
  expect(send).not.toHaveBeenCalled();
});

it("pairs each reply with playback and its own saved question", async () => {
  send.mockResolvedValueOnce({ message: "First reply" }).mockResolvedValueOnce({ message: "Second reply" });
  const { container } = openAsk();
  expect(screen.getByRole("heading").textContent).toBe("What is on your mind?");
  expect(screen.getByRole("textbox")).toHaveProperty("placeholder", "Write to Hint…");
  await write("First question");
  await write("Second question");
  const turns = listAskHistory("letters")[0]!.messages;
  expect(container.querySelector(".ask-note")?.textContent).toBe("First question");
  const first = screen.getByText("First reply");
  const actions = within(first.nextElementSibling as HTMLElement);
  expect(actions.getAllByRole("button")).toHaveLength(2);
  fireEvent.click(actions.getByRole("button", { name: labels["reading.speech.play"] }));
  expect(play).toHaveBeenCalledWith("First reply", turns[1]!.id);
  fireEvent.click(actions.getByRole("button", { name: "Use this question in Tarot" }));
  expect(window.history.state.askMessageId).toBe(turns[0]!.id);
});

it("keeps history and the saved line in the sheet, starts fresh and reopens a letter", async () => {
  send.mockResolvedValueOnce({ message: "Saved reply" });
  openAsk();
  await write("A past question");
  expect(screen.queryByText(labels["quality.askSaved"]!)).toBeNull();
  expect(screen.queryByText(labels["quality.askNew"]!)).toBeNull();
  fireEvent.click(button(labels["quality.askHistory"]!));
  const sheet = within(screen.getByRole("dialog", { name: labels["quality.askHistory"] }));
  expect(sheet.getByText(labels["quality.askSaved"]!)).toBeTruthy();
  fireEvent.click(sheet.getByRole("button", { name: labels["quality.askNew"] }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.queryByText("Saved reply")).toBeNull();
  fireEvent.click(button(labels["quality.askHistory"]!));
  fireEvent.click(button("A past question"));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getByText("Saved reply")).toBeTruthy();
  expect(send).toHaveBeenCalledTimes(1);
});

it("keeps crisis support readable without offering a Tarot handoff", async () => {
  send.mockResolvedValueOnce({ source: "safety", message: "Support reply" });
  openAsk();
  await write("self-harm");
  expect(screen.getByText("Support reply")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Use this question in Tarot" })).toBeNull();
});

it("leaves a limited question in the composer with retry disabled", async () => {
  send.mockRejectedValueOnce({ status: 429 });
  openAsk();
  await write("Try later");
  expect(screen.getByTestId("ask-error").textContent).toContain(labels["ask.error.limit"]);
  expect(button(labels["quality.retry"]!)).toHaveProperty("disabled", true);
  expect(screen.getByRole("textbox")).toHaveProperty("value", "Try later");
});

it("restores a draft, shows both voice controls and cancels recording without losing it", async () => {
  markRoomVisitClosed("ask");
  writeTextDraft(textDraftKey("ask", "letters"), "An unsent thought");
  listen.mockImplementation(async (options: HintSpeechOptions) => {
    options.onStart?.();
    return { stop: vi.fn(), cancel: vi.fn() };
  });
  openAsk();
  fireEvent.click(button("Restore draft"));
  expect(button(labels["tarot.chatVoice.open"]!)).toHaveProperty("disabled", true);
  await act(async () => fireEvent.click(button(labels["tarot.voice.start"]!)));
  expect(screen.getByRole("img", { name: labels["tarot.flow.question.voiceListening"] })).toBeTruthy();
  fireEvent.click(button(labels["tarot.voice.cancel"]!));
  expect(screen.getByRole("textbox")).toHaveProperty("value", "An unsent thought");
  expect(send).not.toHaveBeenCalled();
});

it.each(["bright", "dark"])("keeps the %s Ask targets at least 44pt and its styles out of Tarot", async theme => {
  const style = document.createElement("style");
  style.textContent = readFileSync(`${import.meta.dirname}/ask-letters.css`, "utf8");
  document.head.append(style);
  document.documentElement.dataset.hintTheme = theme;
  try {
    const { container } = openAsk();
    const starters = container.querySelectorAll(".ask-starters button");
    expect(starters).toHaveLength(3);
    for (const row of starters) expect(parseFloat(getComputedStyle(row).minHeight)).toBeGreaterThanOrEqual(44);
    send.mockResolvedValueOnce({ message: "A longer reply. ".repeat(90) });
    await write("A note");
    const buttons = container.querySelectorAll(".ask-actions button, .ask-writing-row button, .ask-layout header button");
    expect(buttons.length).toBeGreaterThanOrEqual(5);
    for (const control of buttons) {
      const size = getComputedStyle(control);
      expect(parseFloat(size.width)).toBeGreaterThanOrEqual(44);
      expect(parseFloat(size.height)).toBeGreaterThanOrEqual(44);
    }
    const tarot = document.createElement("div");
    tarot.className = "tarot-reading-theme";
    tarot.innerHTML = '<div data-keyboard-bar><textarea class="hint-chat-input"></textarea><button></button></div>';
    container.append(tarot);
    for (const rule of Array.from(style.sheet!.cssRules)) {
      if ("selectorText" in rule) expect(tarot.querySelector(String(rule.selectorText))).toBeNull();
    }
  } finally {
    style.remove();
    delete document.documentElement.dataset.hintTheme;
  }
});
