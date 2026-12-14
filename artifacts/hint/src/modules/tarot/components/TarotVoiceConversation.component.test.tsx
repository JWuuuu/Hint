/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { HintSpeechOptions } from "../../../lib/speechRecognition";
const recognition = vi.hoisted(() => ({ start: vi.fn(), listen: vi.fn() }));
vi.mock("../../../lib/speechRecognition", () => ({ startHintSpeechRecognition: recognition.start }));
vi.mock("../../../lib/mobile/appLifecycle", () => ({ addNativeAppStateListener: recognition.listen }));
vi.mock("../../../lib/i18n", async importOriginal => ({ ...await importOriginal<typeof import("../../../lib/i18n")>(), useLanguage: () => ({ language: "en", t: (key: string) => key }) }));
vi.mock("../logic/useTarotReducedMotion", () => ({ useTarotReducedMotion: () => true }));
import { TarotVoiceConversation } from "./TarotVoiceConversation";
let callbacks: HintSpeechOptions[];
let cancel: ReturnType<typeof vi.fn>;
const playback = () => ({ id: null, status: "idle" as const, play: vi.fn(async (_text: string, _id: string) => true), stop: vi.fn() });
beforeEach(() => {
  Element.prototype.scrollTo = vi.fn();
  recognition.listen.mockReset().mockResolvedValue(async () => undefined);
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
  await act(async () => callbacks[0].onTranscript("The complete?"));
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
    await vi.advanceTimersByTimeAsync(2999);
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
    callbacks[0].onTranscript("One complete?");
    await vi.advanceTimersByTimeAsync(2999);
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
  expect(callbacks[0]).toMatchObject({ continuous: true, keepListening: true, conversation: true });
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

it("shows only whole lines at the live edge and restores the older line when scrolling back", () => {
  render(<TarotVoiceConversation onSend={vi.fn()} onClose={vi.fn()} playback={playback()} busy={false} />);
  act(() => callbacks[0].onTranscript("What is one small thing I can do today?"));
  fireEvent.click(screen.getByRole("button", { name: "tarot.chatVoice.showTranscript" }));
  const feed = screen.getByRole("region");
  const words = screen.getByText("What is one small thing I can do today?");
  Object.defineProperties(feed, { clientHeight: { value: 186 }, scrollHeight: { value: 331 } });
  vi.spyOn(feed, "getBoundingClientRect").mockReturnValue(new DOMRect(20, 299, 335, 186));
  const bounds = vi.spyOn(words, "getBoundingClientRect").mockReturnValue(new DOMRect(33, 197, 309, 280));
  words.style.lineHeight = "70px";
  fireEvent.scroll(feed, { target: { scrollTop: 145 } });
  expect(words.style.clipPath).toBe("inset(140px 0 0)");
  fireEvent.scroll(feed, { target: { scrollTop: 80 } });
  expect(words.style.clipPath).toBe("");
  bounds.mockReturnValue(new DOMRect(33, 159, 309, 280));
  fireEvent.scroll(feed, { target: { scrollTop: 145 } });
  expect(words.style.clipPath).toBe("inset(140px 0 0)");
  expect(words.textContent).toBe("What is one small thing I can do today?");
});

it("gives a paused draft the space used by instructions and keeps Resume and End available", async () => {
  render(<TarotVoiceConversation onSend={vi.fn()} onClose={vi.fn()} playback={playback()} busy={false} />);
  await act(async () => callbacks[0].onTranscript("When I think about"));
  fireEvent.click(screen.getByRole("button", { name: "tarot.chatVoice.pause" }));
  expect(screen.getByRole("status").textContent).toBe("tarot.chatVoice.paused");
  expect(screen.queryByText("tarot.chatVoice.pausedHint")).toBeNull();
  expect(screen.getByRole("region").textContent).toContain("When I think about");
  expect(screen.getByRole("button", { name: "tarot.chatVoice.resume" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "tarot.chatVoice.end" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "tarot.chatVoice.hideTranscript" }));
  expect(screen.getByText("tarot.chatVoice.pausedHint")).toBeTruthy();
  expect(screen.queryByRole("region")).toBeNull();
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
  expect(screen.queryByRole("img", { name: "tarot.chatVoice.listening" })).toBeNull();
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
    callbacks[0].onTranscript("One question?");
    await vi.advanceTimersByTimeAsync(3000);
  });
  expect(send).toHaveBeenCalledExactlyOnceWith("One question?");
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

it("tries the microphone again only on Resume after fixing access in Settings", async () => {
  recognition.start.mockImplementationOnce(async (options: HintSpeechOptions) => {
    callbacks.push(options);
    options.onError("permission");
    throw new Error("Denied");
  });
  const send = vi.fn();
  render(<TarotVoiceConversation onSend={send} onClose={vi.fn()} playback={playback()} busy={false} />);
  expect(screen.getByRole("button", { name: "tarot.chatVoice.useText" })).toBeTruthy();
  act(() => { recognition.listen.mock.calls[0][0](false); recognition.listen.mock.calls[0][0](true); });
  expect(callbacks).toHaveLength(1);
  expect(screen.getByRole("alert").textContent).toBe("tarot.voice.permission");
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "tarot.chatVoice.resume" })));
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.getByRole("status").textContent).toBe("tarot.chatVoice.listening");
  await act(async () => {
    callbacks[0].onTranscript("stale");
    callbacks[1].onTranscript("Can we start over?");
    fireEvent.click(screen.getByRole("button", { name: "tarot.chatVoice.send" }));
  });
  expect(send).toHaveBeenCalledExactlyOnceWith("Can we start over?");
});

it.each(["call", "app background", "hidden", "Pause button"])("keeps an unfinished turn through %s and resumes it once", async cause => {
  vi.useFakeTimers();
  const send = vi.fn(async () => null);
  render(<TarotVoiceConversation onSend={send} onClose={vi.fn()} playback={playback()} busy={false} />);
  await act(async () => callbacks[0].onTranscript("Where should"));
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  act(() => {
    if (cause === "call") callbacks[0].onError("interrupted");
    if (cause === "app background") recognition.listen.mock.calls[0][0](false);
    if (cause === "hidden") {
      hidden.mockReturnValue(true);
      fireEvent(document, new Event("visibilitychange"));
    }
    if (cause === "Pause button") fireEvent.click(screen.getByRole("button", { name: "tarot.chatVoice.pause" }));
    callbacks[0].onTranscript("discard these late words");
    callbacks[0].onEnd();
    hidden.mockReturnValue(false);
    fireEvent(document, new Event("visibilitychange"));
    vi.advanceTimersByTime(90_000);
  });
  expect(callbacks[0].signal?.aborted).toBe(true);
  expect(callbacks).toHaveLength(1);
  expect(send).not.toHaveBeenCalled();
  expect(screen.getByRole("region").textContent).toContain("Where should");
  expect(screen.getByRole("status").textContent).toBe("tarot.chatVoice.paused");
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "tarot.chatVoice.resume" })));
  await act(async () => {
    callbacks[1].onTranscript("I begin?");
    callbacks[1].onTranscript("I begin?");
    fireEvent.click(screen.getByRole("button", { name: "tarot.chatVoice.send" }));
  });
  expect(send).toHaveBeenCalledExactlyOnceWith("Where should I begin?");
  expect(screen.getAllByText("Where should I begin?")).toHaveLength(1);
});

it("allows a long mid-sentence pause, then sends one whole question", async () => {
  vi.useFakeTimers();
  const send = vi.fn(async () => null);
  render(<TarotVoiceConversation onSend={send} onClose={vi.fn()} playback={playback()} busy={false} />);
  await act(async () => {
    callbacks[0].onTranscript("Why do I");
    await vi.advanceTimersByTimeAsync(38_000);
    callbacks[0].onTranscript("Why do I hesitate?");
    await vi.advanceTimersByTimeAsync(2_999);
  });
  expect(send).not.toHaveBeenCalled();
  await act(async () => vi.advanceTimersByTimeAsync(1));
  expect(send).toHaveBeenCalledExactlyOnceWith("Why do I hesitate?");
});

it.each(["", "An unfinished thought"])("turns off after a full quiet minute without sending '%s'", async text => {
  vi.useFakeTimers();
  const send = vi.fn();
  render(<TarotVoiceConversation onSend={send} onClose={vi.fn()} playback={playback()} busy={false} />);
  await act(async () => {
    if (text) callbacks[0].onTranscript(text);
    await vi.advanceTimersByTimeAsync(59_999);
    callbacks[0].onLevel?.(0.01);
    if (text) callbacks[0].onTranscript(text);
  });
  expect(callbacks[0].signal?.aborted).toBe(false);
  await act(async () => vi.advanceTimersByTimeAsync(1));
  expect(callbacks[0].signal?.aborted).toBe(true);
  expect(screen.getByRole("status").textContent).toBe("tarot.chatVoice.paused");
  if (text) expect(screen.getByRole("region").textContent).toContain(text);
  expect(send).not.toHaveBeenCalled();
});

it("uses the full-screen controls for transcription, retry and sending without a duplicate turn", async () => {
  const send = vi.fn().mockRejectedValueOnce(new Error("Offline")).mockResolvedValueOnce("A fresh reply.");
  render(<TarotVoiceConversation onSend={send} onClose={vi.fn()} playback={playback()} busy={false} />);
  expect(screen.getByRole("dialog").getAttribute("data-voice-conversation")).not.toBeNull();
  expect(screen.getByText("common.send")).toBeTruthy();
  await act(async () => {
    callbacks[0].onTranscript("Can we try?");
    callbacks[0].onProcessing?.();
  });
  expect(screen.getByRole("status").textContent).toBe("tarot.voice.processing");
  expect(screen.queryByText("tarot.chatVoice.preparingHint")).toBeNull();
  await act(async () => callbacks[0].onEnd());
  expect(screen.queryByRole("button", { name: "tarot.chatVoice.resume" })).toBeNull();
  expect(screen.queryByText("tarot.chatVoice.errorHint")).toBeNull();
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "tarot.chatVoice.retryQuestion" })));
  expect(send.mock.calls).toEqual([["Can we try?"], ["Can we try?"]]);
  expect(screen.getAllByText("Can we try?")).toHaveLength(1);
  expect(screen.getAllByText("A fresh reply.")).toHaveLength(1);
  expect(callbacks).toHaveLength(2);
});
