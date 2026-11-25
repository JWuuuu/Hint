/** @vitest-environment jsdom */
import { afterEach, beforeEach, expect, it, vi } from "vitest";

type WorkLine = typeof import("./receiptWorkLine");
let inReceiptWorkLine: WorkLine["inReceiptWorkLine"];
let pendingFrames: FrameRequestCallback[] = [], visibility = "visible";
/** The page draws a frame at `now` milliseconds. */
const drawFrame = async (now: number) => { const callbacks = pendingFrames; pendingFrames = []; for (const callback of callbacks) callback(now); await settle(); };
const settle = async () => { for (let turn = 0; turn < 8; turn++) await Promise.resolve(); };
const cancelled = () => { const controller = new AbortController(); controller.abort(); return controller.signal; };

beforeEach(async () => {
  pendingFrames = []; visibility = "visible";
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => pendingFrames.push(callback));
  vi.spyOn(document, "visibilityState", "get").mockImplementation(() => visibility as DocumentVisibilityState);
  vi.resetModules();
  ({ inReceiptWorkLine } = await import("./receiptWorkLine"));
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it("starts a heavy step only once the page has drawn two frames in a row on time", async () => {
  const step = vi.fn(() => "done"), result = inReceiptWorkLine(step);
  await settle();
  await drawFrame(1_000);
  expect(step).not.toHaveBeenCalled();
  // 120 ms since the last frame: the page is still catching up.
  await drawFrame(1_120);
  expect(step).not.toHaveBeenCalled();
  await drawFrame(1_136);
  // One frame on time may be a single lucky gap between two long ones.
  expect(step).not.toHaveBeenCalled();
  await drawFrame(1_152);
  expect(step).toHaveBeenCalledOnce();
  await expect(result).resolves.toBe("done");
});

it("runs heavy steps one at a time, each after its own on-time frames", async () => {
  let finishFirst = () => {};
  const first = vi.fn(() => new Promise<void>(resolve => { finishFirst = resolve; })), second = vi.fn();
  void inReceiptWorkLine(first); void inReceiptWorkLine(second);
  await settle();
  await drawFrame(0); await drawFrame(16); await drawFrame(32);
  expect(first).toHaveBeenCalledOnce();
  await drawFrame(48); await drawFrame(64); await drawFrame(80);
  // The first step has not finished, however many frames go by.
  expect(second).not.toHaveBeenCalled();
  finishFirst(); await settle();
  expect(second).not.toHaveBeenCalled();
  await drawFrame(200); await drawFrame(216);
  expect(second).not.toHaveBeenCalled();
  await drawFrame(232);
  expect(second).toHaveBeenCalledOnce();
});

it("carries on after a step that failed", async () => {
  const failed = inReceiptWorkLine(() => { throw new Error("encoder failed"); }), next = inReceiptWorkLine(() => "next");
  failed.catch(() => {});
  await settle();
  await drawFrame(0); await drawFrame(16); await drawFrame(32);
  await expect(failed).rejects.toThrow("encoder failed");
  await drawFrame(48); await drawFrame(64); await drawFrame(80);
  await expect(next).resolves.toBe("next");
});

it("drops a cancelled step without running it or waiting for a frame", async () => {
  const step = vi.fn(), dropped = inReceiptWorkLine(step, cancelled());
  await expect(dropped).rejects.toMatchObject({ name: "AbortError" });
  expect(step).not.toHaveBeenCalled();
  expect(pendingFrames).toHaveLength(0);
});

it("does not wait for frames while the page is hidden", async () => {
  visibility = "hidden";
  await expect(inReceiptWorkLine(() => "done")).resolves.toBe("done");
  expect(pendingFrames).toHaveLength(0);
});

it("stops waiting when the page cannot draw on time, for the steps already queued too", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const first = vi.fn(), second = vi.fn(), later = vi.fn();
  void inReceiptWorkLine(first); const queued = inReceiptWorkLine(second);
  await vi.advanceTimersByTimeAsync(499);
  expect(first).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  await queued;
  expect(first).toHaveBeenCalledOnce();
  expect(second).toHaveBeenCalledOnce();
  // Once the queue has emptied, the next receipt waits for its frame again.
  void inReceiptWorkLine(later);
  await vi.advanceTimersByTimeAsync(0);
  expect(later).not.toHaveBeenCalled();
});
