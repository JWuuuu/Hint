// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { readTextDraft, textDraftKey } from "../../lib/textDraft";
import { DeviceSessionError } from "../../lib/deviceSessionCore";
import { AskHint } from "./AskHint";
import { listAskHistory } from "./askHistory";

const send = vi.hoisted(() => vi.fn());
const question = "What should I focus on today?";
vi.mock("@workspace/api-client-react", () => ({ sendAmbientChatMessage: send }));
vi.mock("../../lib/identity", async original => ({ ...await original<typeof import("../../lib/identity")>(), getAnonId: () => "spoken-question-fixture" }));
vi.mock("../../lib/i18n", async importOriginal => ({ ...await importOriginal<typeof import("../../lib/i18n")>(),
  useLanguage: () => ({ language: "en", t: (key: string) => key }) }));
vi.mock("../../lib/motionPolicy", () => ({ useMotionPolicy: () => ({ reduced: true, pageVisible: true }) }));
vi.mock("../../lib/mobile/appLifecycle", () => ({ addNativeAppStateListener: async () => async () => undefined }));
vi.mock("../../components/mascot/HintGuide", () => ({ useHintGuideEnabled: () => false, HintGuideSlot: () => null }));
vi.mock("../tarot/logic/useTarotSpeechPlayback", () => ({ useTarotSpeechPlayback: () => ({ id: null, status: "idle", stop: vi.fn() }) }));
vi.mock("./useAskComposerVisibility", () => ({ useAskComposerVisibility: () => null }));
vi.mock("../hold/chat/components/ChatMessage", () => ({ ChatMessage: ({ message }: { message: { content: string } }) => <p>{message.content}</p> }));
vi.mock("../tarot/components/TarotVoiceConversation", () => ({ TarotVoiceConversation: ({ onSend, onClose }: {
  onSend: (text: string) => Promise<unknown>; onClose: () => void;
}) => <div>
  <button onClick={() => void onSend("What should I focus on today?")}>send spoken question</button>
  <button onClick={onClose}>close voice</button>
</div> }));

const previousScroll = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollTo");
beforeEach(() => {
  localStorage.clear(); sessionStorage.clear(); send.mockReset();
  window.history.replaceState(null, "", "/app/ask");
  Object.defineProperty(HTMLElement.prototype, "scrollTo", { configurable: true, value: vi.fn() });
});
afterEach(() => {
  cleanup(); vi.restoreAllMocks();
  if (previousScroll) Object.defineProperty(HTMLElement.prototype, "scrollTo", previousScroll);
  else delete (HTMLElement.prototype as Partial<HTMLElement>).scrollTo;
});

it("keeps a failed spoken question in the typing box after closing voice and retries it successfully", async () => {
  send.mockRejectedValueOnce(new TypeError("Failed to fetch"));
  render(<AskHint />);
  fireEvent.click(screen.getByRole("button", { name: "tarot.chatVoice.open" }));
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "send spoken question" })));
  await waitFor(() => expect(screen.getByTestId("ask-error").textContent).toContain("ask.error.offline"));
  fireEvent.click(screen.getByRole("button", { name: "close voice" }));
  expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe(question);
  send.mockResolvedValueOnce({ message: "Take your time.", source: "api" });
  fireEvent.click(screen.getByRole("button", { name: "quality.retry" }));
  await waitFor(() => expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe(""));
  expect(send).toHaveBeenCalledTimes(2);
  expect(send.mock.calls.map(([request]) => request.followUp)).toEqual([question, question]);
});

it("keeps a spoken question in the draft while sending and clears it on success", async () => {
  let resolve!: (reply: object) => void;
  send.mockReturnValue(new Promise(done => { resolve = done; }));
  render(<AskHint />);
  fireEvent.click(screen.getByRole("button", { name: "tarot.chatVoice.open" }));
  fireEvent.click(screen.getByRole("button", { name: "send spoken question" }));
  fireEvent.click(screen.getByRole("button", { name: "close voice" }));
  const key = textDraftKey("ask", "spoken-question-fixture");
  expect(readTextDraft(key)?.text).toBe(question);
  expect(screen.getByRole("textbox")).toHaveProperty("disabled", true);
  await act(async () => resolve({ message: "Take your time.", source: "api" }));
  expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe("");
  expect(readTextDraft(key)).toBeNull();
  expect(send).toHaveBeenCalledTimes(1);
});

it("keeps a spoken follow-up retryable when the host returns a startup page after voice closes", async () => {
  let finish!: (page: string) => void;
  send.mockResolvedValueOnce({ message: "Start small.", source: "api" })
    .mockReturnValueOnce(new Promise<string>(resolve => { finish = resolve; }))
    .mockResolvedValueOnce({ message: "Choose one task.", source: "api" });
  render(<AskHint />);
  const box = screen.getByRole("textbox") as HTMLTextAreaElement;
  fireEvent.change(box, { target: { value: "How do I begin?" } });
  fireEvent.click(screen.getByRole("button", { name: "common.send" }));
  await screen.findByRole("textbox", { name: "ask.writeBack" });
  fireEvent.click(screen.getByRole("button", { name: "ask.writeBack" }));
  const voice = screen.getByRole("button", { name: "tarot.chatVoice.open" });
  expect(voice).toHaveProperty("disabled", false);
  fireEvent.click(voice);
  fireEvent.click(screen.getByRole("button", { name: "send spoken question" }));
  fireEvent.click(screen.getByRole("button", { name: "close voice" }));
  await act(async () => finish("<!DOCTYPE html><html>Starting</html>"));

  expect(screen.getByTestId("ask-error").textContent).toContain("ask.error.offline");
  expect(box.value).toBe(question);
  const saved = () => listAskHistory("spoken-question-fixture")[0]?.messages.map(message => message.content);
  expect(saved()).toEqual(["How do I begin?", "Start small."]);
  expect(send).toHaveBeenCalledTimes(2);
  fireEvent.click(screen.getByRole("button", { name: "quality.retry" }));
  await screen.findByText("Choose one task.");
  expect(send).toHaveBeenCalledTimes(3);
  expect(send.mock.calls[2][0]).toEqual(send.mock.calls[1][0]);
  expect(saved()).toEqual(["How do I begin?", "Start small.", question, "Choose one task."]);
  await waitFor(() => expect(box.value).toBe(""));
});

it("offers Connect for an invitation failure without resending or losing the spoken question", async () => {
  send.mockRejectedValueOnce(new DeviceSessionError("invite"));
  const connect = vi.fn();
  window.addEventListener("hint:show-invite", connect, { once: true });
  render(<AskHint />);
  fireEvent.click(screen.getByRole("button", { name: "tarot.chatVoice.open" }));
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "send spoken question" })));
  fireEvent.click(screen.getByRole("button", { name: "close voice" }));
  expect(screen.queryByRole("button", { name: "quality.retry" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Connect" }));
  expect(connect).toHaveBeenCalledOnce();
  expect(send).toHaveBeenCalledOnce();
  expect(screen.getByRole("textbox")).toHaveProperty("value", question);
});
