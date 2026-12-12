/** @vitest-environment jsdom */
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { HintSpeechOptions } from "../../../lib/speechRecognition";
const speech = vi.hoisted(() => ({ start: vi.fn() }));
vi.mock("../../../lib/speechRecognition", () => ({ startHintSpeechRecognition: speech.start }));
vi.mock("../../../lib/mobile/appLifecycle", () => ({ addNativeAppStateListener: async () => async () => undefined }));
import { LISTENING_LIMIT_MS, SILENCE_LIMIT_MS, useReadingDictation } from "./useReadingDictation";

let callbacks: HintSpeechOptions;
beforeEach(() => {
  vi.useFakeTimers();
  speech.start.mockReset().mockImplementation(async (options: HintSpeechOptions) => {
    callbacks = options;
    return { stop: vi.fn(async () => undefined), cancel: vi.fn(async () => undefined) };
  });
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });
function setup(draft = "") {
  const onDraft = vi.fn();
  const onComplete = vi.fn();
  return { ...renderHook(() => useReadingDictation({ draft, onDraft, onComplete, language: "en", t: key => key })), onDraft, onComplete };
}

it("waits for microphone readiness and sends the finished transcript with the existing draft exactly once", async () => {
  const view = setup("About today:");
  await act(async () => view.result.current.start());
  expect(view.result.current.status).toBe("starting");
  expect(callbacks.continuous).toBe(true);
  expect(callbacks.keepListening).toBe(true);
  act(() => callbacks.onStart?.());
  expect(view.result.current.status).toBe("listening");
  act(() => callbacks.onTranscript("what should I try?"));
  expect(view.onDraft).toHaveBeenLastCalledWith("About today: what should I try?");
  act(() => { callbacks.onEnd(); callbacks.onEnd(); vi.advanceTimersByTime(2000); });
  expect(view.onComplete).toHaveBeenCalledExactlyOnceWith("About today: what should I try?");
  expect(view.result.current.status).toBe("idle");
});

it("keeps listening through pauses and keeps the words after a full minute of quiet", async () => {
  const view = setup();
  await act(async () => view.result.current.start());
  act(() => { callbacks.onStart?.(); callbacks.onTranscript("What should"); vi.advanceTimersByTime(20_000); });
  expect(view.onComplete).not.toHaveBeenCalled();
  expect(view.result.current.status).toBe("listening");
  act(() => { callbacks.onTranscript("What should I do?"); vi.advanceTimersByTime(SILENCE_LIMIT_MS - 1); });
  expect(view.onComplete).not.toHaveBeenCalled();
  await act(async () => { vi.advanceTimersByTime(1); callbacks.onEnd(); });
  expect(view.onComplete).toHaveBeenCalledExactlyOnceWith("What should I do?");
  expect(view.result.current.status).toBe("idle");
});

it("a voice restarts the quiet minute; room noise does not", async () => {
  const view = setup();
  await act(async () => view.result.current.start());
  act(() => { callbacks.onStart?.(); callbacks.onTranscript("Still thinking"); });
  act(() => { vi.advanceTimersByTime(SILENCE_LIMIT_MS - 1000); callbacks.onLevel?.(0.7); vi.advanceTimersByTime(SILENCE_LIMIT_MS - 1000); });
  expect(view.result.current.status).toBe("listening");
  act(() => { callbacks.onLevel?.(0.05); });
  await act(async () => { vi.advanceTimersByTime(1000); callbacks.onEnd(); });
  expect(view.onComplete).toHaveBeenCalledExactlyOnceWith("Still thinking");
});

it("ends after one quiet minute despite identical transcripts every ten seconds for two minutes", async () => {
  const view = setup();
  await act(async () => view.result.current.start());
  act(() => { callbacks.onStart?.(); callbacks.onTranscript("My question"); });
  for (let elapsed = 10_000; elapsed <= 120_000; elapsed += 10_000) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
      callbacks.onTranscript("My question");
    });
    if (elapsed < SILENCE_LIMIT_MS) expect(view.result.current.status).toBe("listening");
    else {
      expect(view.result.current.status).toBe("idle");
      expect(view.onComplete).toHaveBeenCalledExactlyOnceWith("My question");
    }
  }
});

it("closes quietly after a minute when nothing was said", async () => {
  const view = setup("An unfinished draft");
  await act(async () => view.result.current.start());
  act(() => callbacks.onStart?.());
  await act(async () => { vi.advanceTimersByTime(SILENCE_LIMIT_MS); callbacks.onEnd(); });
  expect(view.result.current.status).toBe("idle");
  expect(view.result.current.notice).toBeNull();
  expect(view.onComplete).not.toHaveBeenCalled();
});

it("ends a turn at the hard ceiling even in a room that never goes quiet", async () => {
  const view = setup();
  await act(async () => view.result.current.start());
  act(() => { callbacks.onStart?.(); callbacks.onTranscript("Words"); });
  for (let elapsed = 0; elapsed < LISTENING_LIMIT_MS - 30_000; elapsed += 30_000) act(() => { vi.advanceTimersByTime(30_000); callbacks.onLevel?.(0.9); });
  expect(view.result.current.status).toBe("listening");
  await act(async () => { vi.advanceTimersByTime(30_000); callbacks.onEnd(); });
  expect(view.onComplete).toHaveBeenCalledExactlyOnceWith("Words");
});

it("Confirm flushes the last words and hands the whole text over once", async () => {
  speech.start.mockImplementation(async (options: HintSpeechOptions) => {
    callbacks = options;
    return { cancel: vi.fn(), stop: async () => { options.onProcessing?.(); options.onTranscript("the complete final phrase"); options.onEnd(); } };
  });
  const view = setup("About today:");
  await act(async () => view.result.current.start());
  act(() => { callbacks.onStart?.(); callbacks.onTranscript("the complete"); });
  await act(async () => view.result.current.confirm());
  expect(view.onComplete).toHaveBeenCalledExactlyOnceWith("About today: the complete final phrase");
  expect(view.result.current.status).toBe("idle");
  await act(async () => view.result.current.confirm());
  expect(view.onComplete).toHaveBeenCalledTimes(1);
});

it("Confirm keeps the words even when the capture route never reports its end", async () => {
  const view = setup();
  await act(async () => view.result.current.start());
  act(() => { callbacks.onStart?.(); callbacks.onTranscript("Half a thought"); });
  await act(async () => view.result.current.confirm());
  expect(view.onComplete).toHaveBeenCalledExactlyOnceWith("Half a thought");
  expect(view.result.current.status).toBe("idle");
});

it("Cancel throws the spoken words away and puts the draft back as it was", async () => {
  const view = setup("About today:");
  await act(async () => view.result.current.start());
  act(() => { callbacks.onStart?.(); callbacks.onTranscript("never mind this"); });
  expect(view.onDraft).toHaveBeenLastCalledWith("About today: never mind this");
  act(() => view.result.current.cancel());
  expect(view.onDraft).toHaveBeenLastCalledWith("About today:");
  expect(view.result.current.status).toBe("idle");
  act(() => { callbacks.onTranscript("late words"); callbacks.onEnd(); vi.advanceTimersByTime(SILENCE_LIMIT_MS); });
  expect(view.onComplete).not.toHaveBeenCalled();
  expect(view.onDraft).toHaveBeenLastCalledWith("About today:");
  expect(callbacks.signal?.aborted).toBe(true);
});

it("passes live loudness to whoever draws it, only while a turn is open", async () => {
  const view = setup(), heard: number[] = [];
  const unsubscribe = view.result.current.subscribeLevel(level => heard.push(level));
  await act(async () => view.result.current.start());
  act(() => { callbacks.onStart?.(); callbacks.onLevel?.(0.2); callbacks.onLevel?.(0.8); });
  expect(heard).toEqual([0.2, 0.8]);
  act(() => { view.result.current.cancel(); callbacks.onLevel?.(0.9); });
  expect(heard).toEqual([0.2, 0.8]);
  unsubscribe();
});

it.each(["stop", "error", "unmount", "hidden"])("does not auto-send after %s, even with late results", async reason => {
  const view = setup();
  await act(async () => view.result.current.start());
  act(() => { callbacks.onStart?.(); callbacks.onTranscript("A partial thought"); });
  act(() => {
    if (reason === "stop") view.result.current.stop();
    if (reason === "error") callbacks.onError("network");
    if (reason === "unmount") view.unmount();
    if (reason === "hidden") {
      vi.spyOn(document, "hidden", "get").mockReturnValue(true);
      document.dispatchEvent(new Event("visibilitychange"));
    }
    callbacks.onTranscript("Late words"); callbacks.onEnd();
    vi.advanceTimersByTime(2000);
  });
  expect(view.onComplete).not.toHaveBeenCalled();
  expect(view.onDraft).toHaveBeenLastCalledWith("A partial thought");
  expect(callbacks.signal?.aborted).toBe(true);
});

it("never submits a pre-existing draft when no speech was captured", async () => {
  const view = setup("An unfinished draft");
  await act(async () => view.result.current.start());
  act(() => { callbacks.onStart?.(); callbacks.onEnd(); });
  expect(view.onComplete).not.toHaveBeenCalled();
});

it("flushes final words on manual stop and leaves them editable without auto-sending", async () => {
  speech.start.mockImplementation(async (options: HintSpeechOptions) => {
    callbacks = options;
    return { cancel: vi.fn(), stop: async () => {
      options.onProcessing?.();
      options.onTranscript("the complete final phrase");
      options.onEnd();
    } };
  });
  const view = setup("About today:");
  await act(async () => view.result.current.start());
  act(() => { callbacks.onStart?.(); callbacks.onTranscript("the complete"); });
  await act(async () => view.result.current.start());
  expect(view.onDraft).toHaveBeenLastCalledWith("About today: the complete final phrase");
  expect(view.onComplete).not.toHaveBeenCalled();
  expect(view.result.current.status).toBe("idle");
  act(() => { callbacks.onTranscript("Late words"); callbacks.onEnd(); });
  expect(view.onDraft).toHaveBeenCalledTimes(2);
});

it("stops a stalled startup and ignores a delayed microphone callback", async () => {
  const view = setup();
  await act(async () => view.result.current.start());
  act(() => { vi.advanceTimersByTime(12000); callbacks.onStart?.(); });
  expect(view.result.current.status).toBe("idle");
  expect(view.result.current.notice).toBe("tarot.voice.failed");
  expect(callbacks.signal?.aborted).toBe(true);
  expect(view.onComplete).not.toHaveBeenCalled();
});

it.each([["zh", "zh-CN"], ["en", "en-US"]] as const)("asks every capture route for the menu language's own locale (%s as %s)", async (language, locale) => {
  const view = renderHook(() => useReadingDictation({ draft: "", onDraft: vi.fn(), onComplete: vi.fn(), language, t: key => key }));
  await act(async () => view.result.current.start());
  expect(callbacks.language).toBe(locale);
});

it("keeps what the person typed, in any script or language, in front of the dictated words", async () => {
  const typed = "給蕭雅：Mercury retrograde 的事，", onDraft = vi.fn(), onComplete = vi.fn();
  const view = renderHook(() => useReadingDictation({ draft: typed, onDraft, onComplete, language: "zh", t: key => key }));
  await act(async () => view.result.current.start());
  act(() => { callbacks.onStart?.(); callbacks.onTranscript("今天的天空很蓝。"); callbacks.onEnd(); });
  expect(onDraft).toHaveBeenLastCalledWith(`${typed} 今天的天空很蓝。`);
  expect(onComplete).toHaveBeenCalledExactlyOnceWith(`${typed} 今天的天空很蓝。`);
});

it("dictates again onto a corrected draft without bringing back the words that were corrected", async () => {
  let draft = "";
  const onDraft = vi.fn((text: string) => { draft = text; }), onComplete = vi.fn((text: string) => { draft = text; });
  const view = renderHook(() => useReadingDictation({ draft, onDraft, onComplete, language: "en", t: key => key }));
  await act(async () => view.result.current.start());
  act(() => { callbacks.onStart?.(); callbacks.onTranscript("A bluebird rests beside the quiet lake."); callbacks.onEnd(); });
  expect(draft).toBe("A bluebird rests beside the quiet lake.");
  draft = "The blue bird rests beside the quiet lake."; view.rerender();
  await act(async () => view.result.current.start());
  act(() => { callbacks.onStart?.(); callbacks.onTranscript("What does it mean?"); callbacks.onEnd(); });
  expect(draft).toBe("The blue bird rests beside the quiet lake. What does it mean?");
});

it("starts cleanly after an error and leaves the earlier draft as it was", async () => {
  const onDraft = vi.fn(), onComplete = vi.fn();
  const view = renderHook(() => useReadingDictation({ draft: "关于今天：", onDraft, onComplete, language: "zh", t: key => key }));
  await act(async () => view.result.current.start());
  const failed = callbacks;
  act(() => { failed.onStart?.(); failed.onError("network"); });
  expect(view.result.current.notice).toBe("tarot.voice.network"); expect(onDraft).not.toHaveBeenCalled();
  await act(async () => view.result.current.start());
  expect(view.result.current.notice).toBeNull(); expect(callbacks).not.toBe(failed);
  act(() => { callbacks.onStart?.(); failed.onTranscript("旧的话"); callbacks.onTranscript("我该怎么办？"); callbacks.onEnd(); });
  expect(onComplete).toHaveBeenCalledExactlyOnceWith("关于今天： 我该怎么办？");
  expect(onDraft).not.toHaveBeenCalledWith(expect.stringContaining("旧的话"));
});

it("does not leave Confirm locked when a pause interrupts final processing", async () => {
  let finishOld!: () => void;
  speech.start.mockImplementationOnce(async (options: HintSpeechOptions) => {
    callbacks = options;
    return { cancel: vi.fn(), stop: () => new Promise<void>(done => { finishOld = done; }) };
  });
  const view = setup();
  await act(async () => view.result.current.start());
  act(() => { callbacks.onStart?.(); callbacks.onTranscript("stale"); });
  let pending!: Promise<void>;
  act(() => { pending = view.result.current.confirm(); });
  act(() => callbacks.onError("interrupted"));
  await act(async () => view.result.current.start());
  act(() => { callbacks.onStart?.(); callbacks.onTranscript("next"); });
  await act(async () => view.result.current.confirm());
  expect(view.onComplete).toHaveBeenCalledExactlyOnceWith("next");
  await act(async () => { finishOld(); await pending; });
  expect(view.onComplete).toHaveBeenCalledOnce();
});
