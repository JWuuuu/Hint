// The printer is painted from large pictures. The first time the browser paints one it has to decode it,
// and that used to happen in the frame that opens the share screen, right after the tap. Decoding them a
// moment after the share button appears moves that work out of the tap.
import type { HintTheme } from "../../components/app/theme";
import { publicAsset } from "../../lib/publicAsset";

/** The share button appears with the revealed card; let that settle before asking for more work. */
const SETTLE_MS = 600;
/** Held for as long as the app is open, so the browser keeps the decoded pictures. */
const kept = new Map<string, HTMLImageElement>();

/** The large pictures the share screen's printer paints in `theme`. */
export function receiptPrinterPictures(theme: HintTheme): string[] {
  const picture = (name: string) => publicAsset(`receipt-printer/hint-printer-${name}.png`);
  // One picture per theme: the lavender printer, and the same printer in the night's plum.
  return [picture(theme === "bright" ? "lavender" : "lavender-night")];
}

/**
 * Decodes the printer's pictures for `theme` once the page has a quiet moment. Each picture is decoded
 * once however often this is asked. Returns a function that calls the request off if it has not started.
 */
export function warmReceiptPrinterPictures(theme: HintTheme): () => void {
  if (typeof Image !== "function") return () => {};
  const decode = () => {
    for (const src of receiptPrinterPictures(theme)) {
      if (kept.has(src)) continue;
      const image = new Image();
      if (typeof image.decode !== "function") continue;
      image.decoding = "async";
      image.src = src;
      kept.set(src, image);
      // A picture that failed is forgotten, so the next share button tries again.
      image.decode().catch(() => { if (kept.get(src) === image) kept.delete(src); });
    }
  };
  if (typeof requestIdleCallback === "function" && typeof cancelIdleCallback === "function") {
    const request = requestIdleCallback(decode, { timeout: 2_000 });
    return () => cancelIdleCallback(request);
  }
  const timer = setTimeout(decode, SETTLE_MS);
  return () => clearTimeout(timer);
}
