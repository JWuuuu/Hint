// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AskHint } from "./AskHint";

const state = vi.hoisted(() => ({
  reduced: false,
  chat: { messages: [] as { id: string; role: "user" | "assistant"; content: string }[], isThinking: false } as {
    messages: { id: string; role: "user" | "assistant"; content: string }[]; isThinking: boolean; error?: string; canRetry?: boolean;
  },
  speech: { id: null as string | null, status: "idle", play: vi.fn(), stop: vi.fn() },
}));
vi.mock("./useAskHintChat", () => ({ useAskHintChat: () => state.chat }));
vi.mock("./useAskComposerVisibility", () => ({ useAskComposerVisibility: () => null }));
vi.mock("./askHistory", () => ({ listAskHistory: () => [], subscribeToAskHistory: () => () => {} }));
vi.mock("../../lib/identity", async original => ({ ...await original<typeof import("../../lib/identity")>(), getAnonId: () => "scroll-fixture" }));
vi.mock("../../lib/i18n", async importOriginal => ({ ...await importOriginal<typeof import("../../lib/i18n")>(), useLanguage: () => ({ t: (key: string) => key, language: "en" }) }));
vi.mock("../../lib/motionPolicy", () => ({ useMotionPolicy: () => ({ reduced: state.reduced, pageVisible: true }) }));
vi.mock("../tarot/logic/useTarotSpeechPlayback", () => ({ useTarotSpeechPlayback: () => state.speech }));
vi.mock("../../components/mascot/HintGuide", () => ({ useHintGuideEnabled: () => true,
  HintGuideSlot: ({ context }: { context: unknown }) => <output data-testid="guide-context">{JSON.stringify(context)}</output> }));
vi.mock("../hold/chat/components/FollowUpInput", () => ({ FollowUpInput: ({ onOpenVoiceConversation }: { onOpenVoiceConversation?: () => void }) =>
  <><textarea /><button type="button" onClick={onOpenVoiceConversation}>open voice</button></> }));
vi.mock("../tarot/components/TarotVoiceConversation", () => ({ TarotVoiceConversation: ({ onClose }: { onClose: () => void }) =>
  <div data-testid="voice-conversation"><button type="button" onClick={onClose}>end voice</button></div> }));
vi.mock("../hold/chat/components/ChatMessage", () => ({ ChatMessage: ({ message }: { message: { content: string } }) => <p>{message.content}</p> }));

const scrollTo = vi.fn();
const previousScroll = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollTo");
beforeEach(() => {
  state.reduced = false;
  state.chat = { messages: [], isThinking: false };
  state.speech.id = null;state.speech.status = "idle";state.speech.stop.mockClear();
  scrollTo.mockClear();
  Object.defineProperty(HTMLElement.prototype, "scrollTo", { configurable: true, value: scrollTo });
  vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(900);
});
afterEach(() => {
  cleanup(); vi.restoreAllMocks();
  if (previousScroll) Object.defineProperty(HTMLElement.prototype, "scrollTo", previousScroll);
  else delete (HTMLElement.prototype as Partial<HTMLElement>).scrollTo;
});

it("opens an empty invitation at the top and returns there after a conversation is cleared", () => {
  const view = render(<AskHint />);
  expect(scrollTo).toHaveBeenLastCalledWith({ top: 0, behavior: "auto" });
  expect(view.container.querySelector(".hint-app-scroll")?.classList.contains("scroll-smooth")).toBe(false);
  state.chat.messages = [{ id: "question", role: "user", content: "A fictional question" }];
  view.rerender(<AskHint />);
  expect(scrollTo).toHaveBeenLastCalledWith({ top: 900, behavior: "smooth" });
  state.chat.messages = [];
  view.rerender(<AskHint />);
  expect(scrollTo).toHaveBeenLastCalledWith({ top: 0, behavior: "auto" });
});

it.each([true, false])("keeps the last question below the header when a long reply arrives (reduced=%s)", reduced => {
  state.reduced = reduced;
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(320);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const top = this.getAttribute("role") === "region" ? 200 : this.textContent === "Latest question" ? 370 : 0;
    return new DOMRect(0, top, 320, 80);
  });
  state.chat.messages = [
    { id: "old", role: "user", content: "Earlier question" },
    { id: "latest", role: "user", content: "Latest question" },
  ];
  const view = render(<AskHint />);
  screen.getByRole("region").scrollTop = 100;
  state.chat.messages.push({ id: "answer", role: "assistant", content: "Long answer" });
  view.rerender(<AskHint />);
  expect(scrollTo).toHaveBeenLastCalledWith({ top: 258, behavior: reduced ? "auto" : "smooth" });
});

it("keeps the iOS invitation in place when the typing bar gets focus", () => {
  document.documentElement.dataset.hintPlatform = "ios";
  try {
    render(<AskHint />);
    const guide = screen.getByTestId("guide-context");
    expect(guide.closest("header")).toBeNull();
    fireEvent.focus(screen.getByRole("textbox"));
    expect(screen.getByTestId("guide-context")).toBe(guide);
    expect(JSON.parse(guide.textContent!)).toMatchObject({ keyboardOpen: true });
  } finally {
    delete document.documentElement.dataset.hintPlatform;
  }
});

it("keeps new conversation activity at the bottom without smooth scrolling when motion is reduced", () => {
  state.reduced = true;
  state.chat.isThinking = true;
  const view = render(<AskHint />);
  expect(scrollTo).toHaveBeenLastCalledWith({ top: 900, behavior: "auto" });
  state.chat.isThinking = false;
  state.chat.messages = [{ id: "question", role: "user", content: "A fictional question" }];
  view.rerender(<AskHint />);
  expect(scrollTo).toHaveBeenLastCalledWith({ top: 900, behavior: "auto" });
});

it("connects the active response's actual audio and stops it for a new request or conversation", () => {
  state.chat.messages = [{ id: "answer", role: "assistant", content: "A fictional answer" }];
  state.speech.id = "answer";state.speech.status = "loading";
  const view = render(<AskHint />);
  const context = () => JSON.parse(view.getByTestId("guide-context").textContent!);
  expect(context()).toMatchObject({ phase: "preparing", audioPlaying: false });
  state.speech.status = "playing";view.rerender(<AskHint />);
  expect(context()).toMatchObject({ phase: "speaking", audioPlaying: true });
  state.chat.isThinking = true;view.rerender(<AskHint />);
  expect(context()).toMatchObject({ phase: "thinking", audioPlaying: false });
  expect(state.speech.stop).toHaveBeenCalledTimes(1);
  state.speech.stop.mockClear();state.chat.isThinking = false;
  state.chat.messages = [{ id: "another-answer", role: "assistant", content: "Another saved answer" }];
  view.rerender(<AskHint />);
  expect(context()).toMatchObject({ phase: "reading", audioPlaying: false });
  expect(state.speech.stop).toHaveBeenCalledTimes(1);
});

it("offers Retry for a failed request but not for a question that is too long to send", () => {
  state.chat = { messages: [], isThinking: false, error: "ask.error.quiet", canRetry: true };
  const view = render(<AskHint />);
  expect(view.getByRole("button", { name: "quality.retry" })).toBeTruthy();
  state.chat = { messages: [], isThinking: false, error: "ask.error.tooLong", canRetry: false };
  view.rerender(<AskHint />);
  expect(view.getByText("ask.error.tooLong")).toBeTruthy();
  expect(view.queryByRole("button", { name: "quality.retry" })).toBeNull();
});

it("opens the full-screen spoken conversation from the composer and lets it speak its own answers", () => {
  const view = render(<AskHint />);
  expect(screen.queryByTestId("voice-conversation")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "open voice" }));
  expect(screen.getByTestId("voice-conversation")).toBeTruthy();
  // The conversation's own playback is not one of the chat messages; it must not be cut off.
  state.speech.stop.mockClear();
  state.speech.id = "voice-conversation"; state.speech.status = "playing";
  view.rerender(<AskHint />);
  expect(state.speech.stop).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "end voice" }));
  expect(screen.queryByTestId("voice-conversation")).toBeNull();
  expect(state.speech.stop).toHaveBeenCalled();
});

it("goes home by the same control as every other room", () => {
  render(<AskHint />);
  const home = document.querySelector<HTMLAnchorElement>('a[data-space-home="true"]')!;
  expect(home.getAttribute("href")).toBe("/app");
  expect(home.className).toContain("min-h-11");
});
