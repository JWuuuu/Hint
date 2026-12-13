import { useEffect } from "react";
import { useLanguage } from "../../lib/i18n";
import { subscribeToDailyReceiptFallbacks } from "../../lib/dailyReceipts";
import { useDailyTarotDay } from "../../lib/useDailyTarotDay";
import { addNativeAppStateListener } from "../../lib/mobile/appLifecycle";
import { refreshReminders } from "../../lib/mobile/dailyReminder";

export function onReturn(refresh: () => void) {
  const visible = () => { if (!document.hidden) refresh(); };
  const stop = addNativeAppStateListener(active => { if (active) refresh(); }).catch(() => null);
  document.addEventListener("visibilitychange", visible);
  window.addEventListener("hint:identity-changed", refresh);
  return () => {
    document.removeEventListener("visibilitychange", visible);
    window.removeEventListener("hint:identity-changed", refresh);
    void stop.then(remove => remove?.());
  };
}

export function ReminderSync() {
  const day = useDailyTarotDay();
  const { language } = useLanguage();
  useEffect(() => {
    const refresh = () => { void refreshReminders(language).catch(() => {}); };
    refresh();
    const stop = onReturn(refresh);
    const unsubscribe = subscribeToDailyReceiptFallbacks(refresh);
    return () => { stop(); unsubscribe(); };
  }, [day, language]);
  return null;
}
