// Only encoding runs here. Text, artwork, orientation and layout are drawn by
// the existing renderer before its pixels are transferred to this worker.
import { receiptPixelsPng } from "./receiptPixelsPng";

self.onmessage = async ({ data }: MessageEvent<{ bitmap?: ImageBitmap; width: number; height: number; pixels?: Uint8ClampedArray }>) => {
  const { bitmap, pixels, width, height } = data;
  let canvas: OffscreenCanvas | undefined;
  try {
    if (pixels) {
      self.postMessage({ blob: await receiptPixelsPng(width, height, pixels) });
      return;
    }
    if (!bitmap) throw new Error("Receipt pixels unavailable");
    canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas unavailable");
    context.drawImage(bitmap, 0, 0);
    bitmap.close();
    const blob = await canvas.convertToBlob({ type: "image/png" });
    self.postMessage({ blob });
  } catch {
    self.postMessage({ error: "Receipt export failed" });
  } finally {
    bitmap?.close();
    if (canvas) canvas.width = canvas.height = 0;
  }
};

export {};
