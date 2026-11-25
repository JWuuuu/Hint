// A receipt's SVG can only show a card picture that is written into it as a data URL. Encoding one picture
// as PNG holds the page still for tens of milliseconds, and a receipt needs the same picture for the saved
// image, for the paper on screen and again for every reprint. Each picture is encoded once and shared.
import { inReceiptWorkLine } from "./receiptWorkLine";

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
  return inReceiptWorkLine(() => {
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas unavailable");
    context.drawImage(image, 0, 0);
    return canvas.toDataURL("image/png");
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
