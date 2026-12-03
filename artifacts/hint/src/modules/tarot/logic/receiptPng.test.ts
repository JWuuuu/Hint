/** @vitest-environment jsdom */
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createReceiptPng } from "./receiptPng";

class EncodingWorker {
  static current: EncodingWorker;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: ((event: { preventDefault: () => void }) => void) | null = null;
  onmessageerror: (() => void) | null = null;
  postMessage = vi.fn();
  terminate = vi.fn();
  constructor() { EncodingWorker.current = this; }
}
const bitmap = { width: 1800, height: 2800, close: vi.fn() };
const canvas = { width: 1800, height: 2800, toBlob: vi.fn() } as unknown as HTMLCanvasElement;

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  vi.stubGlobal("Worker", EncodingWorker);
  vi.stubGlobal("OffscreenCanvas", class { convertToBlob() {} });
  vi.stubGlobal("createImageBitmap", vi.fn().mockResolvedValue(bitmap));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it("transfers original-size pixels, resolves only a real PNG and releases its worker", async () => {
  const pending = createReceiptPng(canvas);
  await Promise.resolve();
  const worker = EncodingWorker.current;
  expect(worker.postMessage).toHaveBeenCalledWith({ bitmap }, [bitmap]);
  expect(canvas.toBlob).not.toHaveBeenCalled();
  const blob = new Blob(["png"], { type: "image/png" });
  worker.onmessage!({ data: { blob } });
  await expect(pending).resolves.toBe(blob);
  expect(worker.terminate).toHaveBeenCalledOnce();
  expect(worker.onmessage).toBeNull();
  expect(vi.getTimerCount()).toBe(0);
});

it("cancels encoding and ignores a late result after closing or changing identity", async () => {
  const controller = new AbortController();
  const pending = createReceiptPng(canvas, controller.signal);
  const rejected = expect(pending).rejects.toMatchObject({ name: "AbortError" });
  await Promise.resolve();
  const worker = EncodingWorker.current;
  const late = worker.onmessage!;
  controller.abort();
  late({ data: { blob: new Blob(["private"], { type: "image/png" }) } });
  await rejected;
  expect(worker.terminate).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);
});

it("closes pixels that become ready after cancellation without posting them", async () => {
  let finish!: (value: typeof bitmap) => void;
  vi.mocked(createImageBitmap).mockReturnValueOnce(new Promise(resolve => { finish = resolve as typeof finish; }));
  const controller = new AbortController();
  const pending = createReceiptPng(canvas, controller.signal);
  const rejected = expect(pending).rejects.toMatchObject({ name: "AbortError" });
  controller.abort();
  finish(bitmap);
  await rejected;
  expect(bitmap.close).toHaveBeenCalledOnce();
  expect(EncodingWorker.current.postMessage).not.toHaveBeenCalled();
});

it.each(["error", "messageerror", "invalid", "timeout"])("surfaces %s and releases resources for a retry", async mode => {
  const pending = createReceiptPng(canvas);
  const rejected = expect(pending).rejects.toThrow(/Receipt export/);
  await Promise.resolve();
  const worker = EncodingWorker.current;
  if (mode === "error") worker.onerror!({ preventDefault: vi.fn() });
  if (mode === "messageerror") worker.onmessageerror!();
  if (mode === "invalid") worker.onmessage!({ data: { blob: new Blob([]) } });
  if (mode === "timeout") await vi.advanceTimersByTimeAsync(5_000);
  await rejected;
  expect(worker.terminate).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);
});

it("retains a cancellable full-resolution export when workers are unavailable", async () => {
  vi.stubGlobal("Worker", undefined);
  let callback!: BlobCallback;
  vi.mocked(canvas.toBlob).mockImplementationOnce(value => { callback = value; });
  const controller = new AbortController();
  const pending = createReceiptPng(canvas, controller.signal);
  const rejected = expect(pending).rejects.toMatchObject({ name: "AbortError" });
  expect(canvas.toBlob).toHaveBeenCalledWith(expect.any(Function), "image/png");
  controller.abort();
  callback(new Blob(["late"], { type: "image/png" }));
  await rejected;
  expect(canvas.width).toBe(1800);
  expect(vi.getTimerCount()).toBe(0);
});

it("transfers unscaled RGBA to the worker when this browser lacks OffscreenCanvas encoding", async () => {
  vi.stubGlobal("OffscreenCanvas", undefined);
  vi.stubGlobal("CompressionStream", class {});
  const pixels = new Uint8ClampedArray(3 * 2 * 4);
  const getImageData = vi.fn(() => ({ data: pixels }));
  const source = { width: 3, height: 2, getContext: vi.fn(() => ({ getImageData })), toBlob: vi.fn() } as unknown as HTMLCanvasElement;
  const pending = createReceiptPng(source);
  const worker = EncodingWorker.current;
  expect(getImageData).toHaveBeenCalledWith(0, 0, 3, 2);
  expect(worker.postMessage).toHaveBeenCalledWith({ pixels, width: 3, height: 2 }, [pixels.buffer]);
  expect(source.toBlob).not.toHaveBeenCalled();
  const blob = new Blob(["png"], { type: "image/png" });
  worker.onmessage!({ data: { blob } });
  await expect(pending).resolves.toBe(blob);
  expect(worker.terminate).toHaveBeenCalledOnce();
});

it("still falls back when neither worker encoder is supported", async () => {
  vi.stubGlobal("OffscreenCanvas", undefined);
  vi.stubGlobal("CompressionStream", undefined);
  vi.mocked(canvas.toBlob).mockImplementationOnce(callback => callback(new Blob(["png"], { type: "image/png" })));
  await expect(createReceiptPng(canvas)).resolves.toBeInstanceOf(Blob);
  expect(canvas.toBlob).toHaveBeenCalledOnce();
});

it.each(["constructor", "load"])("preserves native encoding when the raw-pixel worker fails at %s", async mode => {
  vi.stubGlobal("OffscreenCanvas", undefined);
  vi.stubGlobal("CompressionStream", class {});
  if (mode === "constructor") vi.stubGlobal("Worker", class { constructor() { throw new DOMException("Unsupported", "NotSupportedError"); } });
  const blob = new Blob(["native png"], { type: "image/png" });
  const source = {
    width: 3, height: 2,
    getContext: () => ({ getImageData: () => ({ data: new Uint8ClampedArray(24) }) }),
    toBlob: vi.fn((callback: BlobCallback) => callback(blob)),
  } as unknown as HTMLCanvasElement;
  const pending = createReceiptPng(source);
  if (mode === "load") EncodingWorker.current.onerror!({ preventDefault: vi.fn() });
  await expect(pending).resolves.toBe(blob);
  expect(source.toBlob).toHaveBeenCalledOnce();
  expect([source.width, source.height]).toEqual([3, 2]);
  expect(vi.getTimerCount()).toBe(0);
});

it("keeps cancellation and the original timeout authoritative during native fallback", async () => {
  vi.stubGlobal("OffscreenCanvas", undefined);
  vi.stubGlobal("CompressionStream", class {});
  vi.stubGlobal("Worker", class { constructor() { throw new Error("Blocked worker"); } });
  for (const mode of ["cancel", "timeout"]) {
    const controller = new AbortController();
    let late!: BlobCallback;
    vi.mocked(canvas.toBlob).mockImplementationOnce(callback => { late = callback; });
    const pending = createReceiptPng(canvas, controller.signal);
    const rejected = expect(pending).rejects.toMatchObject(mode === "cancel" ? { name: "AbortError" } : { message: "Receipt export timed out" });
    if (mode === "cancel") controller.abort(); else await vi.advanceTimersByTimeAsync(5000);
    late(new Blob(["late"], { type: "image/png" }));
    await rejected;
    expect(vi.getTimerCount()).toBe(0);
  }
});
