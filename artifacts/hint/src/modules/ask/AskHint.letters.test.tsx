// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { markRoomVisitClosed, markRoomVisitStarted } from "../../components/app/roomVisits";
import { LanguageProvider, TRANSLATIONS, type HintLanguage } from "../../lib/i18n";
import { textDraftKey, writeTextDraft } from "../../lib/textDraft";
import type { HintSpeechOptions } from "../../lib/speechRecognition";
import { AskHint } from "./AskHint";
import { listAskHistory } from "./askHistory";

const { send, play, listen } = vi.hoisted(() => ({ send: vi.fn(), play: vi.fn(), listen: vi.fn() }));
vi.mock("@workspace/api-client-react", () => ({ sendAmbientChatMessage: send }));
vi.mock("../../lib/identity", async original => ({ ...await original<typeof import("../../lib/identity")>(), getAnonId: () => "letters" }));
vi.mock("../../lib/speechRecognition", () => ({ startHintSpeechRecognition: listen }));
vi.mock("../../lib/mobile/appLifecycle", () => ({ addNativeAppStateListener: async () => async () => undefined }));
vi.mock("../../lib/motionPolicy", () => ({ useMotionPolicy: () => ({ reduced: true, pageVisible: true }) }));
vi.mock("../tarot/logic/useTarotSpeechPlayback", () => ({ useTarotSpeechPlayback: () => ({ id: null, status: "idle", stop: vi.fn(), play }) }));
vi.mock("../../components/mascot/HintGuide", () => ({
  useHintGuideEnabled: () => true,
  HintGuideSlot: ({ className }: { className: string }) => <div className={className} data-testid="guide" />,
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
  act(() => screen.getByRole("textbox").focus());
  fireEvent.change(screen.getByRole("textbox"), { target: { value: question } });
  await act(async () => fireEvent.click(button(labels["common.send"]!)));
  await waitFor(() => expect(document.querySelector('[data-leaving="true"]')).toBeNull());
}

it.each(["en", "zh", "es", "ja", "ko"] as const)("keeps the %s invitation and starter actions on the sky", language => {
  const { container } = openAsk(language);
  const copy = TRANSLATIONS[language];
  const paper = container.querySelector(".ask-paper")!;
  expect(paper.contains(screen.getByTestId("guide"))).toBe(true);
  expect(paper.querySelector(".ask-dear")?.textContent).toBe(copy["ask.salutation"]);
  expect(paper.querySelector("time")?.textContent).toBe(new Date().toLocaleDateString(
    language === "en" ? "en-GB" : language, { weekday: "long", day: "numeric", month: "long" }));
  expect(paper.querySelector("textarea")).toHaveProperty("placeholder", copy["ask.placeholder"]);
  expect(paper.querySelector(".ask-seal")).toHaveProperty("disabled", true);
  expect(screen.getByText(copy["ask.borrow"]!)).toBeTruthy();
  expect(container.querySelector("h1, details, summary, .ask-starters svg, .underline")).toBeNull();
  expect(container.querySelectorAll(".ask-starters button")).toHaveLength(3);
  for (const n of [3, 2, 1]) {
    const starter = copy[`ask.starter.${n}`]!;
    fireEvent.click(button(starter));
    const field = screen.getByRole("textbox");
    expect(document.activeElement).toBe(field);
    expect(field).toHaveProperty("value", starter);
    expect(paper.querySelector(".ask-seal")).toHaveProperty("disabled", false);
    expect(container.querySelector(".ask-starters")).toBeNull();
    fireEvent.change(field, { target: { value: "" } });
    expect(container.querySelector(".ask-starters")).toBeNull();
    act(() => field.blur());
  }
  expect(send).not.toHaveBeenCalled();
});

it("pairs each reply with playback and its own saved question", async () => {
  send.mockResolvedValueOnce({ message: "First reply" }).mockResolvedValueOnce({ message: "Second reply" });
  const { container } = openAsk();
  expect(screen.getByText("Dear Hint,")).toBeTruthy();
  expect(screen.getByRole("textbox")).toHaveProperty("placeholder", "write the messy version");
  await write("First question");
  const strip = screen.getByRole("textbox", { name: "Write back" });
  fireEvent.click(button("Write back"));
  expect(document.activeElement).toBe(strip);
  expect(strip).toHaveProperty("placeholder", "write the messy version");
  await write("Second question");
  const turns = listAskHistory("letters")[0]!.messages;
  expect(container.querySelector(".ask-note p")?.textContent).toBe("First question");
  expect(container.querySelector(".ask-note i")?.textContent).toContain("Sent ");
  expect(container.querySelector(".ask-note time")?.getAttribute("datetime")).toBe(turns[0]!.createdAt);
  expect(container.querySelector(".ask-signature")?.textContent).toBe("Hint");
  expect(container.querySelector(".ask-reply > .ask-star")).toBeTruthy();
  const first = screen.getByText("First reply");
  const actions = within(first.closest(".ask-reply") as HTMLElement);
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

it("centres the paper with its starters and keeps both paper backgrounds level", async () => {
  const style = document.createElement("style");
  style.textContent = readFileSync(`${import.meta.dirname}/ask-letters.css`, "utf8");
  document.head.append(style);
  try {
    const { container } = openAsk();
    const group = container.querySelector(".ask-writing")!;
    const layout = getComputedStyle(group);
    expect(layout.marginBlock).toBe("auto");
    expect(layout.paddingInline).toBe("var(--ask-margin)");
    expect(layout.paddingBlock).toBe("var(--ask-gap)");
    expect(group.querySelector(".ask-paper > .ask-corner")).toBe(screen.getByTestId("guide"));
    expect(group.querySelector(".ask-paper ~ .ask-starters")).toBeTruthy();

    // The paper is painted by ::before in both the full and Write back states.
    const paperRules = Array.from(style.sheet!.cssRules).filter((rule): rule is CSSStyleRule =>
      "selectorText" in rule && String(rule.selectorText).includes(".ask-paper::before"));
    expect(paperRules.length).toBeGreaterThan(0);
    for (const rule of paperRules) expect(rule.style.transform).not.toMatch(/rotate|skew/);

    send.mockResolvedValueOnce({ message: "A reply" });
    await write("A note");
    expect(container.querySelector('[data-collapsed="true"] .ask-paper')).toBeTruthy();
    expect(getComputedStyle(group).marginBlock).not.toBe("auto");
  } finally {
    style.remove();
  }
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
    const buttons = container.querySelectorAll(".ask-actions button, .ask-writing-row button, .ask-layout header button, .ask-seal");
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

it("keeps the outgoing sheet during the fade, then shows a single note and the writing star", async () => {
  let finish!: (reply: object) => void;
  send.mockReturnValue(new Promise(resolve => { finish = resolve; }));
  const { container } = openAsk();
  const field = screen.getByRole("textbox");
  fireEvent.change(field, { target: { value: "A thought" } });
  fireEvent.click(button(labels["common.send"]!));
  expect(container.querySelector('[data-reduced="true"] [data-leaving="true"]')).toBeTruthy();
  expect(field).toHaveProperty("value", "A thought");
  expect(await screen.findByRole("textbox", { name: "Write back" })).toBe(field);
  expect(field).toHaveProperty("value", "");
  expect(screen.getByText("Hint is writing back").querySelector(".ask-star")).toBeTruthy();
  expect(container.querySelectorAll(".ask-note")).toHaveLength(1);
  await act(async () => finish({ message: "A first line.\n\nA second paragraph." }));
  expect(screen.queryByText("Hint is writing back")).toBeNull();
  expect(container.querySelectorAll(".ask-reply p")).toHaveLength(2);
  expect(send).toHaveBeenCalledOnce();
});
