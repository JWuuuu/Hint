/** @vitest-environment jsdom */
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { HintSpeechOptions } from "../../../lib/speechRecognition";
const speech = vi.hoisted(() => ({ start: vi.fn() }));
vi.mock("../../../lib/speechRecognition", () => ({ startHintSpeechRecognition: speech.start }));
vi.mock("../../../lib/mobile/appLifecycle", () => ({ addNativeAppStateListener: async () => async () => undefined }));
import { useReadingDictation } from "./useReadingDictation";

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
  expect(callbacks.continuous).toBe(false);
  act(() => callbacks.onStart?.());
  expect(view.result.current.status).toBe("listening");
  act(() => callbacks.onTranscript("what should I try?"));
  expect(view.onDraft).toHaveBeenLastCalledWith("About today: what should I try?");
  act(() => { callbacks.onEnd(); callbacks.onEnd(); vi.advanceTimersByTime(2000); });
  expect(view.onComplete).toHaveBeenCalledExactlyOnceWith("About today: what should I try?");
  expect(view.result.current.status).toBe("idle");
});

it("sends after a short speech pause and resets that wait as more words arrive", async () => {
  const view = setup();
  await act(async () => view.result.current.start());
  act(() => { callbacks.onStart?.(); callbacks.onTranscript("What should"); vi.advanceTimersByTime(1000); });
  expect(view.onComplete).not.toHaveBeenCalled();
  act(() => { callbacks.onTranscript("What should I do?"); vi.advanceTimersByTime(1199); });
  expect(view.onComplete).not.toHaveBeenCalled();
  act(() => vi.advanceTimersByTime(1));
  expect(view.onComplete).toHaveBeenCalledExactlyOnceWith("What should I do?");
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
