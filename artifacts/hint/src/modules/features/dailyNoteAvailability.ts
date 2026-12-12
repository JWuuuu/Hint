import type { HintLanguage } from "../../lib/i18n";

export type NoteRestriction = "future" | "unavailable";

export const dailyNoteMessages: Record<HintLanguage, Record<NoteRestriction, string>> = {
  en: {
    future: "You can write a note when this day begins at 00:00 UTC.",
    unavailable: "There’s no saved reading or note to edit for this date.",
  },
  zh: {
    future: "当天从世界协调时（UTC）00:00 开始，届时可以写笔记。",
    unavailable: "这一天没有可编辑的已保存解读或笔记。",
  },
  es: {
    future: "Podrás escribir una nota cuando empiece ese día a las 00:00 UTC.",
    unavailable: "No hay ninguna lectura ni nota guardada para editar en esta fecha.",
  },
  ja: {
    future: "この日のメモは、当日の午前0時（UTC）から書けます。",
    unavailable: "この日に編集できる保存済みのリーディングやメモはありません。",
  },
  ko: {
    future: "해당 날짜의 00:00 UTC부터 메모를 쓸 수 있어요.",
    unavailable: "이 날짜에는 편집할 수 있는 저장된 리딩이나 메모가 없어요.",
  },
};

// Only the Daily service knows whether an unopened past card still has an editable note.
export function dailyNoteRestriction(error: unknown): NoteRestriction | null {
  const { status, data } = (error ?? {}) as { status?: number; data?: { code?: string } };
  if (status === 409 && data?.code === "DAILY_READING_NOT_AVAILABLE") return "future";
  if (status === 409 && data?.code === "DAILY_READING_EXPIRED") return "unavailable";
  if (status === 404 && data?.code === "DAILY_READING_NOT_FOUND") return "unavailable";
  return null;
}
