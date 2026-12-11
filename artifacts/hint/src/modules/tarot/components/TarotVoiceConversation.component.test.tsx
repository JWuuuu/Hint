/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { HintSpeechOptions } from "../../../lib/speechRecognition";
const recognition = vi.hoisted(() => ({ start: vi.fn() }));
vi.mock("../../../lib/speechRecognition", () => ({ startHintSpeechRecognition: recognition.start }));
vi.mock("../../../lib/mobile/appLifecycle", () => ({ addNativeAppStateListener: async () => async () => undefined }));
vi.mock("../../../lib/i18n", async importOriginal => ({ ...await importOriginal<typeof import("../../../lib/i18n")>(), useLanguage: () => ({ language: "en", t: (key: string) => key }) }));
vi.mock("../logic/useTarotReducedMotion", () => ({ useTarotReducedMotion: () => true }));
import { TarotVoiceConversation } from "./TarotVoiceConversation";
let callbacks: HintSpeechOptions[];
let cancel: ReturnType<typeof vi.fn>;
const playback = () => ({ id: null, status: "idle" as const, play: vi.fn(async (_text: string, _id: string) => true), stop: vi.fn() });
beforeEach(() => {
  Element.prototype.scrollTo = vi.fn();
  callbacks = []; cancel = vi.fn(async () => undefined);
  recognition.start.mockReset().mockImplementation(async (options: HintSpeechOptions) => {
    callbacks.push(options); options.onStart?.(); return { stop: vi.fn(async () => undefined), cancel };
  });
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });
it("keeps listening through three seconds of speech levels without new words, then flushes once after quiet", async () => {
  vi.useFakeTimers();
  const stop = vi.fn(async () => {
    callbacks[0].onProcessing?.();
    await new Promise(resolve => setTimeout(resolve, 1500));
    callbacks[0].onTranscript("The complete final question");
    callbacks[0].onEnd();
  });
  recognition.start.mockImplementation(async (options: HintSpeechOptions) => {
    callbacks.push(options); options.onStart?.(); return { stop, cancel };
  });
  const send = vi.fn(async () => null);
  render(<TarotVoiceConversation onSend={send} onClose={vi.fn()} playback={playback()} busy={false} />);
  await act(async () => callbacks[0].onTranscript("The complete"));
  for (let elapsed = 0; elapsed < 3000; elapsed += 100) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
      callbacks[0].onLevel?.(0.7);
    });
  }
  expect(stop).not.toHaveBeenCalled();
  expect(send).not.toHaveBeenCalled();
  await act(async () => {
    callbacks[0].onLevel?.(0.05);
    await vi.advanceTimersByTimeAsync(1199);
  });
  expect(stop).not.toHaveBeenCalled();
  await act(async () => vi.advanceTimersByTimeAsync(1));
  expect(stop).toHaveBeenCalledOnce();
  expect(send).not.toHaveBeenCalled();
  await act(async () => vi.advanceTimersByTimeAsync(3000));
  expect(send).toHaveBeenCalledExactlyOnceWith("The complete final question");
  expect(stop).toHaveBeenCalledOnce();
});

it("restarts the pause on new words and waits for stop to return the final transcript", async () => {
  vi.useFakeTimers();
  const stop = vi.fn(async () => { callbacks[0].onTranscript("One complete question"); });
  recognition.start.mockImplementation(async (options: HintSpeechOptions) => {
    callbacks.push(options); options.onStart?.(); return { stop, cancel };
  });
  const send = vi.fn(async () => null);
  render(<TarotVoiceConversation onSend={send} onClose={vi.fn()} playback={playback()} busy={false} />);
  await act(async () => {
    callbacks[0].onTranscript("One");
    await vi.advanceTimersByTimeAsync(1100);
    callbacks[0].onTranscript("One complete");
    await vi.advanceTimersByTimeAsync(1199);
  });
  expect(send).not.toHaveBeenCalled();
  await act(async () => vi.advanceTimersByTimeAsync(1));
  expect(send).toHaveBeenCalledExactlyOnceWith("One complete question");
  expect(stop).toHaveBeenCalledOnce();
});

it("sends one transcript, speaks its reply, then listens for the next turn", async () => {
  const voice = playback(); const send = vi.fn(async () => "Take one small step.");
  render(<TarotVoiceConversation onSend={send} onClose={vi.fn()} playback={voice} busy={false} />);
  expect(callbacks[0].language).toBe("en-US");
  expect(callbacks[0].continuous).toBe(false);
  await act(async () => { callbacks[0].onTranscript("What should I do?"); callbacks[0].onEnd(); callbacks[0].onEnd(); });
  await waitFor(() => expect(callbacks).toHaveLength(2));
  expect(send).toHaveBeenCalledExactlyOnceWith("What should I do?");
  expect(voice.play).toHaveBeenCalledWith("Take one small step.", "voice-conversation");
});
it("does not send denied microphone input or keep listening", async () => {
  const send = vi.fn();
  render(<TarotVoiceConversation onSend={send} onClose={vi.fn()} playback={playback()} busy={false} />);
  act(() => { callbacks[0].onError("permission"); callbacks[0].onTranscript("late words"); callbacks[0].onEnd(); });
  expect(screen.getByRole("alert").textContent).toBe("tarot.voice.permission");
  expect(send).not.toHaveBeenCalled();
  expect(callbacks[0].signal?.aborted).toBe(true);
});
it("pauses without sending a partial recording and ignores late transcripts", async () => {
  const send = vi.fn();
  render(<TarotVoiceConversation onSend={send} onClose={vi.fn()} playback={playback()} busy={false} />);
  act(() => callbacks[0].onTranscript("A partial question"));
  fireEvent.click(screen.getByRole("button", { name: "tarot.chatVoice.pause" }));
  act(() => { callbacks[0].onTranscript("late words"); callbacks[0].onEnd(); });
  expect(send).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "tarot.chatVoice.resume" })).toBeTruthy();
});
it("does not play or reopen the microphone when a reply arrives after closing", async () => {
  let finish!: (text: string) => void;
  const voice = playback();
  const send = vi.fn(() => new Promise<string>(resolve => { finish = resolve; }));
  const view = render(<TarotVoiceConversation onSend={send} onClose={vi.fn()} playback={voice} busy={false} />);
  act(() => { callbacks[0].onTranscript("My question"); callbacks[0].onEnd(); });
  view.unmount();
  await act(async () => finish("A late reply"));
  expect(voice.play).not.toHaveBeenCalled();
  expect(callbacks).toHaveLength(1);
  expect(voice.stop).toHaveBeenCalled();
});
it("shows a saved text reply if playback fails and waits for an explicit retry", async () => {
  const voice = playback(); voice.play.mockResolvedValue(false);
  render(<TarotVoiceConversation onSend={async () => "Your answer stays here."} onClose={vi.fn()} playback={voice} busy={false} />);
  await act(async () => { callbacks[0].onTranscript("My question"); callbacks[0].onEnd(); });
  expect(screen.getByText("Your answer stays here.")).toBeTruthy();
  expect(screen.getByRole("alert").textContent).toBe("tarot.chatVoice.playbackError");
  expect(callbacks).toHaveLength(1);
});

it("retries failed audio without sending the question again", async () => {
  const voice = playback(); voice.play.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  const send = vi.fn(async () => "An answer to replay.");
  render(<TarotVoiceConversation onSend={send} onClose={vi.fn()} playback={voice} busy={false} />);
  await act(async () => { callbacks[0].onTranscript("My question"); callbacks[0].onEnd(); });
  expect(callbacks).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "tarot.chatVoice.retryReading" }));
  await waitFor(() => expect(callbacks).toHaveLength(2));
  expect(send).toHaveBeenCalledOnce();
  expect(voice.play).toHaveBeenCalledTimes(2);
  expect(voice.play.mock.calls.map(call => call[0])).toEqual(["An answer to replay.", "An answer to replay."]);
});

it("lets the user show and hide the transcript without stopping listening", async () => {
  render(<TarotVoiceConversation onSend={vi.fn()} onClose={vi.fn()} playback={playback()} busy={false} />);
  act(() => callbacks[0].onTranscript("Can you hear me?"));
  expect(screen.queryByRole("region", { name: "tarot.chatVoice.transcript" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "tarot.chatVoice.showTranscript" }));
  expect(screen.getByRole("region").textContent).toContain("Can you hear me?");
  expect(screen.getByRole("button", { name: "tarot.chatVoice.hideTranscript" }).getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(screen.getByRole("button", { name: "tarot.chatVoice.hideTranscript" }));
  expect(screen.queryByRole("region")).toBeNull();
  expect(callbacks).toHaveLength(1);
  expect(callbacks[0].signal?.aborted).toBe(false);
});

it("shows connecting, listening, thinking, audio preparation, speaking, and paused states accurately", async () => {
  recognition.start.mockImplementation(async (options: HintSpeechOptions) => {
    callbacks.push(options); return { stop: vi.fn(async () => undefined), cancel };
  });
  let finish!: (answer: string) => void;
  const voice = playback(); voice.play.mockReturnValue(new Promise(() => undefined));
  const send = vi.fn(() => new Promise<string>(resolve => { finish = resolve; }));
  const view = render(<TarotVoiceConversation onSend={send} onClose={vi.fn()} playback={voice} busy={false} />);
  const phase = () => screen.getByTestId("tarot-voice-orb").getAttribute("data-phase");
  expect(phase()).toBe("starting");
  act(() => callbacks[0].onStart?.());
  expect(phase()).toBe("listening");
  expect(screen.getByRole("status").textContent).toBe("tarot.chatVoice.listening");
  act(() => { callbacks[0].onTranscript("My question"); callbacks[0].onEnd(); });
  expect(phase()).toBe("thinking");
  await act(async () => finish("Your answer"));
  expect(phase()).toBe("preparing");
  view.rerender(<TarotVoiceConversation onSend={send} onClose={vi.fn()} playback={{ ...voice, status: "playing" }} busy={false} />);
  expect(phase()).toBe("speaking");
  fireEvent.click(screen.getByRole("button", { name: "tarot.chatVoice.pause" }));
  expect(phase()).toBe("paused");
  expect(screen.getByRole("button", { name: "tarot.chatVoice.resume" })).toBeTruthy();
  expect(voice.stop).toHaveBeenCalled();
});

it("automatically sends after speech settles and keeps prior turns in the optional transcript", async () => {
  vi.useFakeTimers();
  const send = vi.fn(async () => "Take your time.");
  render(<TarotVoiceConversation onSend={send} onClose={vi.fn()} playback={playback()} busy={false} />);
  await act(async () => {
    callbacks[0].onTranscript("One question");
    await vi.advanceTimersByTimeAsync(1200);
  });
  expect(send).toHaveBeenCalledExactlyOnceWith("One question");
  expect(callbacks).toHaveLength(2);
  fireEvent.click(screen.getByRole("button", { name: "tarot.chatVoice.showTranscript" }));
  expect(screen.getByRole("region").textContent).toContain("One question");
  expect(screen.getByRole("region").textContent).toContain("Take your time.");
  expect(screen.getByTestId("tarot-voice-orb").getAttribute("data-reduced-motion")).toBe("true");
});

it("resends a failed question without reopening the microphone or duplicating the transcript", async () => {
  const voice = playback(); voice.play.mockResolvedValue(false);
  const send = vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce("Your answer.");
  render(<TarotVoiceConversation onSend={send} onClose={vi.fn()} playback={voice} busy={false} />);
  await act(async () => { callbacks[0].onTranscript("Keep this question"); callbacks[0].onEnd(); });
  expect(screen.getByRole("region").textContent).toContain("Keep this question");
  expect(screen.getByRole("alert").textContent).toBe("tarot.chatVoice.failedQuestion");
  fireEvent.click(screen.getByRole("button", { name: "tarot.chatVoice.retryQuestion" }));
  fireEvent.click(screen.getByRole("button", { name: "tarot.chatVoice.retryQuestion" }));
  await waitFor(() => expect(screen.getByText("Your answer.")).toBeTruthy());
  expect(send.mock.calls.map(call => call[0])).toEqual(["Keep this question", "Keep this question"]);
  expect(callbacks).toHaveLength(1);
  expect(screen.getAllByText("Keep this question")).toHaveLength(1);
});

it("keeps a failed question retryable after pausing while its reply is pending", async () => {
  let reject!: (error: Error) => void;
  const voice = playback(); voice.play.mockResolvedValue(false);
  const send = vi.fn().mockImplementationOnce(() => new Promise((_resolve, fail) => { reject = fail; }))
    .mockResolvedValueOnce("Your answer.");
  render(<TarotVoiceConversation onSend={send} onClose={vi.fn()} playback={voice} busy={false} />);
  await act(async () => { callbacks[0].onTranscript("Keep my paused question"); callbacks[0].onEnd(); });
  fireEvent.click(screen.getByRole("button", { name: "tarot.chatVoice.pause" }));
  expect((screen.getByRole("button", { name: "tarot.chatVoice.resume" }) as HTMLButtonElement).disabled).toBe(true);
  await act(async () => reject(new Error("Connection lost")));
  fireEvent.click(screen.getByRole("button", { name: "tarot.chatVoice.retryQuestion" }));
  await waitFor(() => expect(screen.getByText("Your answer.")).toBeTruthy());
  expect(send.mock.calls.map(call => call[0])).toEqual(["Keep my paused question", "Keep my paused question"]);
  expect(screen.getAllByText("Keep my paused question")).toHaveLength(1);
  expect(callbacks).toHaveLength(1);
});

it("keeps a reply that arrives in the background without speaking or reopening the microphone", async () => {
  let finish!: (answer: string) => void;
  const voice = playback();
  const send = vi.fn(() => new Promise<string>(resolve => { finish = resolve; }));
  render(<TarotVoiceConversation onSend={send} onClose={vi.fn()} playback={voice} busy={false} />);
  await act(async () => { callbacks[0].onTranscript("My background question"); callbacks[0].onEnd(); });
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  fireEvent(document, new Event("visibilitychange"));
  await act(async () => finish("Your answer is still here."));
  expect(screen.getByRole("region").textContent).toContain("Your answer is still here.");
  expect(voice.play).not.toHaveBeenCalled();
  expect(callbacks).toHaveLength(1);
  hidden.mockReturnValue(false);
  fireEvent(document, new Event("visibilitychange"));
  fireEvent.click(screen.getByRole("button", { name: "tarot.chatVoice.resume" }));
  await waitFor(() => expect(callbacks).toHaveLength(2));
  expect(send).toHaveBeenCalledOnce();
});

it("can send the next question while interrupted audio is still stopping", async () => {
  let stopAudio!: (played: boolean) => void;
  const voice = playback();
  voice.play.mockImplementationOnce(() => new Promise(resolve => { stopAudio = resolve; }));
  const send = vi.fn().mockResolvedValueOnce("First answer.").mockResolvedValueOnce(null);
  render(<TarotVoiceConversation onSend={send} onClose={vi.fn()} playback={voice} busy={false} />);
  await act(async () => { callbacks[0].onTranscript("First question"); callbacks[0].onEnd(); });
  fireEvent.click(screen.getByRole("button", { name: "tarot.chatVoice.interrupt" }));
  await waitFor(() => expect(callbacks).toHaveLength(2));
  await act(async () => { callbacks[1].onTranscript("Second question"); callbacks[1].onEnd(); });
  expect(send.mock.calls.map(call => call[0])).toEqual(["First question", "Second question"]);
  await act(async () => stopAudio(false));
  expect(screen.getByRole("button", { name: "tarot.chatVoice.retryQuestion" })).toBeTruthy();
  expect(callbacks).toHaveLength(2);
});

it("retries only the audio when playback throws after a successful answer", async () => {
  const voice = playback(); voice.play.mockRejectedValueOnce(new Error("Audio failed")).mockResolvedValueOnce(true);
  const send = vi.fn(async () => "Keep this answer.");
  render(<TarotVoiceConversation onSend={send} onClose={vi.fn()} playback={voice} busy={false} />);
  await act(async () => { callbacks[0].onTranscript("My question"); callbacks[0].onEnd(); });
  expect(screen.getByRole("alert").textContent).toBe("tarot.chatVoice.playbackError");
  expect(screen.queryByRole("button", { name: "tarot.chatVoice.retryQuestion" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "tarot.chatVoice.retryReading" }));
  await waitFor(() => expect(callbacks).toHaveLength(2));
  expect(send).toHaveBeenCalledOnce();
});
