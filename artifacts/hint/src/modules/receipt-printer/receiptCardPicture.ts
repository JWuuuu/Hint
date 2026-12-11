// The receipt SVG embeds each card as a data URL. Encode it off the page thread
// where supported, then share it between the saved image, paper and reprints.
import { inReceiptWorkLine } from "./receiptWorkLine";
import { createReceiptPng } from "../tarot/logic/receiptPng";

/** More than the largest spread, so one receipt never encodes a picture twice. */
const KEPT_PICTURES = 12;
const pictures = new Map<string, Promise<string>>();

function load(src: string, timeoutMs = 2_500): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const timer = setTimeout(() => finish(false), timeoutMs);
    const finish = (loaded: boolean) => {
      clearTimeout(timer);
      image.onload = image.onerror = null;
      if (loaded) resolve(image); else reject(new Error(`Receipt image did not load: ${src}`));
    };
    image.onload = () => finish(true);
    image.onerror = () => finish(false);
    image.crossOrigin = "anonymous";
    image.src = src;
  });
}

async function encode(src: string): Promise<string> {
  const image = await load(src);
  // Encoding is one of the heavy steps of preparing a receipt, so it waits its turn.
  const blob = await inReceiptWorkLine(() => {
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas unavailable");
    context.drawImage(image, 0, 0);
    return createReceiptPng(canvas);
  });
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    // A stuck read would leave the shared cache holding a pending promise on every retry.
    const timer = setTimeout(() => {
      reject(new Error("Receipt picture timed out"));
      reader.abort();
    }, 5_000);
    reader.onloadend = () => clearTimeout(timer);
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reader.onabort = () => reject(reader.error ?? new Error("Receipt picture unavailable"));
    try { reader.readAsDataURL(blob); }
    catch (error) { clearTimeout(timer); reject(error); }
  });
}

/** The card picture at `src` as a PNG data URL. A caller's `signal` cancels its own wait, not the shared work. */
export function embeddedCardPicture(src: string, signal?: AbortSignal): Promise<string> {
  let picture = pictures.get(src);
  // Re-inserting keeps the most recently used pictures at the end of the map.
  pictures.delete(src);
  if (!picture) {
    const fresh = picture = encode(src);
    // A picture that failed is not remembered, so the next receipt can try again.
    fresh.catch(() => { if (pictures.get(src) === fresh) pictures.delete(src); });
  }
  pictures.set(src, picture);
  if (pictures.size > KEPT_PICTURES) pictures.delete(pictures.keys().next().value!);
  if (!signal) return picture;
  const shared = picture;
  return new Promise((resolve, reject) => {
    const cancel = () => reject(new DOMException("Receipt cancelled", "AbortError"));
    if (signal.aborted) { cancel(); return; }
    signal.addEventListener("abort", cancel, { once: true });
    shared.then(resolve, reject).finally(() => signal.removeEventListener("abort", cancel));
  });
}
