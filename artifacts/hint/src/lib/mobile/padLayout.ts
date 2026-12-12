import { useSyncExternalStore } from "react";

type PadWindow = Window & {
  webkit?: { messageHandlers?: { hintPadLayout?: { postMessage: (message: string) => void } } };
};

const changed = "hint:ipad-layout";

export function observePadLayout() {
  const handler = (window as PadWindow).webkit?.messageHandlers?.hintPadLayout;
  if (!handler) return;
  const root = document.documentElement;
  const update = (event: Event) => {
    if ((event as CustomEvent<boolean>).detail === true) root.dataset.hintIpad = "regular";
    else delete root.dataset.hintIpad;
    window.dispatchEvent(new Event(changed));
  };
  window.addEventListener("hint:ipad-width", update);
  handler.postMessage("current");
  return () => window.removeEventListener("hint:ipad-width", update);
}

// Below this width, keep the regular iPad margins and show one pane at a time.
const twoPanes = "(min-width: 720px)";
function subscribe(onChange: () => void) {
  const query = window.matchMedia?.(twoPanes);
  window.addEventListener(changed, onChange);
  query?.addEventListener?.("change", onChange);
  return () => {
    window.removeEventListener(changed, onChange);
    query?.removeEventListener?.("change", onChange);
  };
}

export function usePadPanes() {
  return useSyncExternalStore(subscribe, () =>
    document.documentElement.dataset.hintIpad === "regular" && !!window.matchMedia?.(twoPanes).matches,
    () => false,
  );
}
