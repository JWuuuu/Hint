import { useSyncExternalStore } from "react";
import { getInitialHintTheme } from "../../components/app/theme";
import { HINT_PREFERENCES_UPDATED_EVENT } from "../../lib/preferences";

function subscribeTheme(listener: () => void) {
  window.addEventListener(HINT_PREFERENCES_UPDATED_EVENT, listener);
  window.addEventListener("storage", listener);
  return () => { window.removeEventListener(HINT_PREFERENCES_UPDATED_EVENT, listener); window.removeEventListener("storage", listener); };
}

export function useReceiptTheme() {
  return useSyncExternalStore(subscribeTheme, getInitialHintTheme, () => "dark" as const);
}
