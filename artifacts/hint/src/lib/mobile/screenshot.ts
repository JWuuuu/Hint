import { registerPlugin, type PluginListenerHandle } from "@capacitor/core";

export const screenshot = registerPlugin<{
  addListener(name: "screenshotTaken", callback: (event: { id: string }) => void): Promise<PluginListenerHandle>;
  takeImage(options: { id: string }): Promise<{ base64: string }>;
  discard(options: { id: string }): Promise<void>;
}>("HintScreenshot");

const seenKey = "hint_screenshot_share_seen_v1";
let shownThisSession = false;

export function firstScreenshot() {
  try {
    if (localStorage.getItem(seenKey) === "1") return false;
    localStorage.setItem(seenKey, "1");
  } catch {
    if (shownThisSession) return false;
  }
  shownThisSession = true;
  return true;
}

export async function screenshotImage(id: string) {
  const { base64 } = await screenshot.takeImage({ id });
  const bytes = Uint8Array.from(atob(base64), char => char.charCodeAt(0));
  return new Blob([bytes], { type: "image/png" });
}
