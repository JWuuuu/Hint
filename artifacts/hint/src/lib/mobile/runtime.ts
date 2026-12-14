import { observePadLayout } from "./padLayout";
import { observeDynamicType } from "./dynamicType";
import { followKeyboard } from "./iosKeyboard";
import { configureAbortCompatibility } from "./abortCompatibility";

type CapacitorGlobal = {
  getPlatform?: () => string;
  isNativePlatform?: () => boolean;
};

declare global {
  interface Window {
    Capacitor?: CapacitorGlobal;
  }
}

export function isNativeShell(): boolean {
  if (typeof window === "undefined") return false;
  if (window.Capacitor?.isNativePlatform?.()) return true;
  return window.location.protocol === "capacitor:" || window.location.protocol === "ionic:";
}

export function getMobilePlatform(): string {
  if (typeof window === "undefined") return "web";
  return window.Capacitor?.getPlatform?.() ?? (isNativeShell() ? "native" : "web");
}

/**
 * iPhone zooms the page in when a field under 16px takes focus and never zooms
 * back out. Inside the app there is no pinch-zoom to protect (text size follows
 * the phone's own setting), so the app pins the scale. The website keeps zoom.
 */
export function lockNativeViewportScale(doc: Document = document) {
  const viewport = doc.querySelector('meta[name="viewport"]');
  if (!viewport) return;
  const kept = (viewport.getAttribute("content") ?? "").split(",").map(part => part.trim())
    .filter(part => part && !/^(?:maximum-scale|user-scalable)\s*=/i.test(part));
  viewport.setAttribute("content", [...kept, "maximum-scale=1", "user-scalable=no"].join(", "));
}

export function configureMobileRuntime() {
  if (typeof window === "undefined") return;

  configureAbortCompatibility();

  const root = document.documentElement;
  const syncViewport = () => {
    const viewport = window.visualViewport;
    const visibleHeight = viewport?.height ?? window.innerHeight;
    const keyboardInset = viewport
      ? Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)
      : 0;
    root.style.setProperty("--hint-vh", `${visibleHeight * 0.01}px`);
    root.style.setProperty("--hint-keyboard-inset", `${keyboardInset}px`);
  };

  root.dataset.hintPlatform = getMobilePlatform();
  root.dataset.hintNative = isNativeShell() ? "true" : "false";
  if (isNativeShell()) lockNativeViewportScale();
  if (isNativeShell() && root.dataset.hintPlatform === "ios") {
    // Capacitor opens /. Resolve that one redirect before mounting the router,
    // so the first render already contains the welcome or the current room.
    if (window.location.pathname === "/") {
      const { search, hash } = window.location;
      try {
        window.history.replaceState(window.history.state, "", `/app${search}${hash}`);
      } catch {
        // LegacyProductRedirect still handles the original location.
      }
    }
    // The keyboard covers the WebView. A shrinking visual viewport must not
    // also move the header, backdrop or navigation.
    const syncHeight = () => root.style.setProperty("--hint-vh", `${window.innerHeight * 0.01}px`);
    observePadLayout();
    observeDynamicType();
    followKeyboard();
    syncHeight();
    window.addEventListener("resize", syncHeight, { passive: true });
    return;
  }
  syncViewport();

  window.addEventListener("resize", syncViewport, { passive: true });
  window.visualViewport?.addEventListener("resize", syncViewport, { passive: true });
  window.visualViewport?.addEventListener("scroll", syncViewport, { passive: true });
}
