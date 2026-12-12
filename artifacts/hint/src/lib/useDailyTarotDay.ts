import { useEffect, useState } from "react";
import { getDailyTarotDay, subscribeToDailyReceiptFallbacks } from "./dailyReceipts";

/** Local midnight can be 23 or 25 hours away. Recheck after travel or a clock change. */
export function useDailyTarotDay() {
  const [day, setDay] = useState(getDailyTarotDay);
  useEffect(() => {
    let timer: number;
    function update() {
      window.clearTimeout(timer);
      setDay(getDailyTarotDay());
      const midnight = new Date();
      midnight.setHours(24, 0, 0, 0);
      timer = window.setTimeout(update, Math.min(15_000, Math.max(1, midnight.getTime() - Date.now())));
    }
    update();
    const unsubscribe = subscribeToDailyReceiptFallbacks(update);
    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", update);
    return () => { unsubscribe(); window.clearTimeout(timer); window.removeEventListener("focus", update); document.removeEventListener("visibilitychange", update); };
  }, []);
  return day;
}
