/** @vitest-environment jsdom */
import { afterEach, beforeEach, expect, it, vi } from "vitest";

type Pictures = typeof import("./receiptPrinterPictures");
let warmReceiptPrinterPictures: Pictures["warmReceiptPrinterPictures"];
let receiptPrinterPictures: Pictures["receiptPrinterPictures"];
/** Every picture the page asked the browser for, in order. */
let asked: { src: string; decoding: string; decode: ReturnType<typeof vi.fn> }[] = [];
let decodeFails = false;

beforeEach(async () => {
  asked = []; decodeFails = false;
  vi.useFakeTimers();
  vi.stubGlobal("Image", class {
    decoding = "auto";
    decode = vi.fn(() => decodeFails ? Promise.reject(new Error("decode failed")) : Promise.resolve());
    set src(value: string) { asked.push({ src: value, decoding: this.decoding, decode: this.decode }); }
  });
  vi.resetModules();
  ({ warmReceiptPrinterPictures, receiptPrinterPictures } = await import("./receiptPrinterPictures"));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it("each theme paints its own lavender printer", () => {
  expect(receiptPrinterPictures("bright")).toEqual(["/receipt-printer/hint-printer-lavender.png"]);
  expect(receiptPrinterPictures("dark")).toEqual(["/receipt-printer/hint-printer-lavender-night.png"]);
});

it("decodes the printer's pictures after a short wait, not while the page is busy showing the card", () => {
  warmReceiptPrinterPictures("bright");
  expect(asked).toEqual([]);
  vi.advanceTimersByTime(599);
  expect(asked).toEqual([]);
  vi.advanceTimersByTime(1);
  expect(asked.map(picture => picture.src)).toEqual(receiptPrinterPictures("bright"));
  for (const picture of asked) { expect(picture.decoding).toBe("async"); expect(picture.decode).toHaveBeenCalledTimes(1); }
});

it("uses the browser's idle time where the browser offers it", () => {
  const idle: (() => void)[] = [];
  vi.stubGlobal("requestIdleCallback", (callback: () => void) => idle.push(callback));
  vi.stubGlobal("cancelIdleCallback", vi.fn());
  warmReceiptPrinterPictures("dark");
  vi.advanceTimersByTime(5_000);
  expect(asked).toEqual([]);
  idle[0]();
  expect(asked.map(picture => picture.src)).toEqual(receiptPrinterPictures("dark"));
});

it("decodes each picture once, however many share buttons ask", () => {
  warmReceiptPrinterPictures("dark"); warmReceiptPrinterPictures("dark");
  vi.advanceTimersByTime(600);
  warmReceiptPrinterPictures("bright");
  vi.advanceTimersByTime(600);
  expect(asked.map(picture => picture.src)).toEqual(["/receipt-printer/hint-printer-lavender-night.png", "/receipt-printer/hint-printer-lavender.png"]);
});

it("decodes nothing when it is called off before the wait is over", () => {
  const callOff = warmReceiptPrinterPictures("bright");
  vi.advanceTimersByTime(300);
  callOff();
  vi.advanceTimersByTime(5_000);
  expect(asked).toEqual([]);
});

it("tries a picture again after it failed to decode", async () => {
  decodeFails = true;
  warmReceiptPrinterPictures("dark");
  vi.advanceTimersByTime(600);
  await vi.advanceTimersByTimeAsync(0);
  decodeFails = false;
  warmReceiptPrinterPictures("dark");
  vi.advanceTimersByTime(600);
  expect(asked.map(picture => picture.src)).toEqual(["/receipt-printer/hint-printer-lavender-night.png", "/receipt-printer/hint-printer-lavender-night.png"]);
});

it("skips the optional picture warm-up when the view cannot decode images in advance", () => {
  vi.stubGlobal("Image", class {});
  warmReceiptPrinterPictures("dark");
  expect(() => vi.runAllTimers()).not.toThrow();
  expect(asked).toEqual([]);
});
