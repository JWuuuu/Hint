// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
const native = vi.hoisted(() => ({ id: "", options: {} as Record<string, unknown>, listeners: new Map<string, (event: Record<string, unknown>) => void>(), cancel: vi.fn() }));
vi.mock("../../../lib/mobile/runtime", () => ({ isNativeShell: () => true }));
vi.mock("../../../lib/mobile/appLifecycle", () => ({ addNativeAppStateListener: async () => async () => undefined }));
vi.mock("@capacitor/core", () => ({ registerPlugin: () => ({
  available: async () => ({ available: true }),
  requestPermissions: async () => ({ speechRecognition: "granted", microphone: "granted" }),
  start: async (options: { sessionId: string }) => { native.id = options.sessionId; native.options = options; return { matches: [] }; },
  stop: async () => undefined, cancel: native.cancel,
  addListener: async (name: string, listener: (event: Record<string, unknown>) => void) => {
    native.listeners.set(name, listener); return { remove: async () => { native.listeners.delete(name); } };
  },
}) }));
import { useReadingDictation } from "./useReadingDictation";
afterEach(() => { cleanup(); vi.useRealTimers(); native.listeners.clear(); });
it("manual native Stop keeps the finalization window open despite an intervening partial result", async () => {
  vi.useFakeTimers(); native.cancel.mockReset().mockResolvedValue(undefined);
  const onDraft = vi.fn(), onComplete = vi.fn();
  const view = renderHook(() => useReadingDictation({ draft: "Prefix", onDraft, onComplete, language: "en", t: key => key }));
  await act(async () => view.result.current.start());
  expect(view.result.current.status).toBe("listening");
  let stopping!: Promise<void>;
  act(() => { stopping = view.result.current.start(); });
  expect(view.result.current.status).toBe("processing");
  act(() => native.listeners.get("partialResults")?.({ sessionId: native.id, matches: ["unfinished"] }));
  await act(async () => vi.advanceTimersByTimeAsync(1500));
  expect(view.result.current.status).toBe("processing");
  act(() => native.listeners.get("partialResults")?.({ sessionId: native.id, matches: ["finished sentence"], isFinal: true }));
  await act(async () => stopping);
  expect(onDraft).toHaveBeenLastCalledWith("Prefix finished sentence");
  expect(onComplete).not.toHaveBeenCalled(); expect(view.result.current.status).toBe("idle");
});

it("asks the iPhone recogniser to keep listening and draws only this session's loudness", async () => {
  vi.useFakeTimers(); native.cancel.mockReset().mockResolvedValue(undefined);
  const view = renderHook(() => useReadingDictation({ draft: "", onDraft: vi.fn(), onComplete: vi.fn(), language: "en", t: key => key }));
  const heard: number[] = [];
  view.result.current.subscribeLevel(level => heard.push(level));
  await act(async () => view.result.current.start());
  expect(native.options.keepListening).toBe(true);
  act(() => {
    native.listeners.get("audioLevel")?.({ sessionId: native.id, level: 0.7 });
    native.listeners.get("audioLevel")?.({ sessionId: "another-session", level: 0.9 });
    native.listeners.get("audioLevel")?.({ sessionId: native.id });
  });
  expect(heard).toEqual([0.7]);
});

it("keeps the draft through an incoming call and ignores that session after starting again", async () => {
  vi.useFakeTimers();
  native.cancel.mockReset().mockResolvedValue(undefined);
  let draft = "Ask about";
  const onDraft = vi.fn((text: string) => { draft = text; });
  const onComplete = vi.fn();
  const view = renderHook(() => useReadingDictation({ draft, onDraft, onComplete, language: "en", t: key => key }));
  await act(async () => view.result.current.start());
  const first = native.id;
  const late = native.listeners.get("partialResults")!;
  act(() => {
    late({ sessionId: first, matches: ["the first"] });
    native.listeners.get("listeningState")?.({ sessionId: first, status: "interrupted" });
  });
  expect(view.result.current.status).toBe("idle");
  expect(view.result.current.notice).toBe("tarot.voice.interrupted");
  expect(draft).toBe("Ask about the first");
  expect(onComplete).not.toHaveBeenCalled();
  await act(async () => view.result.current.start());
  expect(native.id).not.toBe(first);
  expect(view.result.current.notice).toBeNull();
  act(() => {
    late({ sessionId: first, matches: ["late"], isFinal: true });
    native.listeners.get("partialResults")?.({ sessionId: native.id, matches: ["step"] });
  });
  await act(async () => {
    const stop = view.result.current.confirm();
    native.listeners.get("partialResults")?.({ sessionId: native.id, matches: ["step"], isFinal: true });
    await stop;
  });
  expect(onComplete).toHaveBeenCalledExactlyOnceWith("Ask about the first step");
});
