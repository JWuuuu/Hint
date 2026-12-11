/** @vitest-environment jsdom */
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createReceiptPng } from "../tarot/logic/receiptPng";
vi.mock("../tarot/logic/receiptPng", () => ({ createReceiptPng: vi.fn() }));

let encodes = 0, failing = false;
type Picture = typeof import("./receiptCardPicture");
let embeddedCardPicture: Picture["embeddedCardPicture"];

beforeEach(async () => {
  encodes = 0; failing = false;
  // A picture file that loads a moment after it is requested, or fails while `failing` is set.
  vi.stubGlobal("Image", class {
    onload: (() => void) | null = null; onerror: (() => void) | null = null;
    crossOrigin = ""; naturalWidth = 768; naturalHeight = 1152;
    set src(_value: string) { const fail = failing; setTimeout(() => (fail ? this.onerror : this.onload)?.(), 5); }
  });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage() {} } as unknown as CanvasRenderingContext2D);
  vi.mocked(createReceiptPng).mockImplementation(async canvas => {
    expect([canvas.width, canvas.height]).toEqual([768, 1152]);
    return new Blob([`encode-${++encodes}`], { type: "image/png" });
  });
  vi.resetModules();
  ({ embeddedCardPicture } = await import("./receiptCardPicture"));
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it("encodes a card picture once for the saved image, the paper on screen and a reprint", async () => {
  const [saved, paper] = await Promise.all([embeddedCardPicture("/cards/star.jpg"), embeddedCardPicture("/cards/star.jpg")]);
  const reprint = await embeddedCardPicture("/cards/star.jpg");
  expect(encodes).toBe(1);
  expect(new Set([saved, paper, reprint])).toEqual(new Set([`data:image/png;base64,${btoa("encode-1")}`]));
});

it("encodes different pictures separately", async () => {
  expect(await embeddedCardPicture("/cards/star.jpg")).not.toBe(await embeddedCardPicture("/cards/moon.jpg"));
  expect(encodes).toBe(2);
});

it("tries again after a picture failed to load", async () => {
  failing = true;
  await expect(embeddedCardPicture("/cards/star.jpg")).rejects.toThrow("Receipt image did not load");
  failing = false;
  await expect(embeddedCardPicture("/cards/star.jpg")).resolves.toBe(`data:image/png;base64,${btoa("encode-1")}`);
});

it("lets one caller cancel without cancelling the other", async () => {
  const closing = new AbortController();
  const cancelled = embeddedCardPicture("/cards/star.jpg", closing.signal), kept = embeddedCardPicture("/cards/star.jpg");
  closing.abort();
  await expect(cancelled).rejects.toMatchObject({ name: "AbortError" });
  await expect(kept).resolves.toBe(`data:image/png;base64,${btoa("encode-1")}`);
  await expect(embeddedCardPicture("/cards/star.jpg", closing.signal)).rejects.toMatchObject({ name: "AbortError" });
});

it("keeps only the most recent pictures", async () => {
  for (let card = 0; card < 13; card++) await embeddedCardPicture(`/cards/${card}.jpg`);
  expect(encodes).toBe(13);
  await embeddedCardPicture("/cards/12.jpg");
  expect(encodes).toBe(13);
  // The oldest of thirteen has been let go and is encoded again when asked for.
  await embeddedCardPicture("/cards/0.jpg");
  expect(encodes).toBe(14);
});

it("discards a stalled picture read so retry can encode the same card again", async () => {
  const original = FileReader;
  const abort = vi.fn();
  vi.stubGlobal("FileReader", class { readAsDataURL() {} abort = abort; });
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  try {
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    const result = embeddedCardPicture("/cards/star.jpg").then(() => "loaded", () => "failed");
    await vi.advanceTimersByTimeAsync(6_000);
    expect(abort).toHaveBeenCalledOnce();
    expect(await result).toBe("failed");
  } finally { vi.useRealTimers(); vi.stubGlobal("FileReader", original); }
  await expect(embeddedCardPicture("/cards/star.jpg")).resolves.toBe(`data:image/png;base64,${btoa("encode-2")}`);
});
