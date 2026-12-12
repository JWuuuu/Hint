import { useEffect, useState } from "react";
import { historyClearVersion } from "../../../lib/clearHistory";
import { assertCurrentIdentity, getAnonId } from "../../../lib/identity";
import type { DailyReport } from "../types/home.types";

export const taskSaveWarning = {
  en: "Your checkmarks are only on this screen. Try again when storage is available.",
  zh: "勾选状态仅保留在此页面。存储空间可用后请重试。",
  es: "Tus marcas solo se guardan en esta pantalla. Vuelve a intentarlo cuando haya espacio.",
  ja: "チェックはこの画面でのみ有効です。空き容量を確認して再試行してください。",
  ko: "체크 표시는 이 화면에만 남습니다. 저장 공간을 확인한 후 다시 시도하세요.",
};

export function useDailyTasks(report: DailyReport) {
  const owner = getAnonId();
  const version = historyClearVersion(owner);
  // Task lists vary by language and birth details. Never apply an old
  // checkmark to a different suggestion just because it has the same index.
  const key = `hint_daily_tasks_v1:${owner}:${report.language}`;
  const list = JSON.stringify([report.date, version, report.tasks.map(task => task.text)]);
  function read() {
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? "null");
      if (saved?.list === list && Array.isArray(saved.checked) && saved.checked.length === report.tasks.length) {
        return saved.checked.map((value: unknown) => value === true) as boolean[];
      }
    } catch { /* The checklist still works without storage. */ }
    return report.tasks.map(() => false);
  }
  const [checked, setChecked] = useState(read);
  const [unsaved, setUnsaved] = useState(false);
  useEffect(() => {
    setChecked(read());
    setUnsaved(false);
    function refresh(event: StorageEvent) {
      if (event.key === key || event.key === null) {
        setChecked(read());
        setUnsaved(false);
      }
    }
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, [key, list]);

  function toggle(index: number) {
    const next = checked.map((value, i) => i === index ? !value : value);
    setChecked(next);
    try {
      assertCurrentIdentity(owner);
      if (version !== historyClearVersion(owner)) throw new Error("History changed");
      const value = JSON.stringify({ list, checked: next });
      localStorage.setItem(key, value);
      setUnsaved(localStorage.getItem(key) !== value);
    } catch { setUnsaved(true); }
  }
  return { checked, toggle, unsaved };
}
