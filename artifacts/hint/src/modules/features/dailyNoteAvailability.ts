import type { HintLanguage } from "../../lib/i18n";

export type NoteRestriction = "future" | "unavailable" | "compatibility";

export const dailyNoteMessages: Record<HintLanguage, Record<NoteRestriction, string>> = {
  en: {
    compatibility: "To protect today’s note, editing is off until Hint can confirm the server supports earlier dates.",
    future: "You can write a note from midnight on this date, local time.",
    unavailable: "There’s no saved reading or note to edit for this date.",
  },
  zh: {
    compatibility: "为保护今天的笔记，在确认服务器支持编辑过去的日期前，暂时无法编辑。",
    future: "当地时间当天零点起就可以写笔记。",
    unavailable: "这一天没有可编辑的已保存解读或笔记。",
  },
  es: {
    compatibility: "Para proteger la nota de hoy, no podrás editar hasta que Hint confirme que el servidor admite fechas anteriores.",
    future: "Podrás escribir una nota desde la medianoche de ese día, hora local.",
    unavailable: "No hay ninguna lectura ni nota guardada para editar en esta fecha.",
  },
  ja: {
    compatibility: "今日のメモを守るため、サーバーが過去の日付に対応していることを確認できるまで編集できません。",
    future: "この日のメモは、現地時間の午前0時から書けます。",
    unavailable: "この日に編集できる保存済みのリーディングやメモはありません。",
  },
  ko: {
    compatibility: "오늘의 메모를 보호하기 위해 서버가 이전 날짜를 지원하는지 확인할 때까지 편집할 수 없어요.",
    future: "현지 시간으로 해당 날짜의 자정부터 메모를 쓸 수 있어요.",
    unavailable: "이 날짜에는 편집할 수 있는 저장된 리딩이나 메모가 없어요.",
  },
};

// Only the Daily service knows whether an unopened past card still has an editable note.
export function dailyNoteRestriction(error: unknown): NoteRestriction | null {
  const { status, data } = (error ?? {}) as { status?: number; data?: { code?: string } };
  if (data?.code === "API_UPDATE_REQUIRED" || (status === 404 && (!data?.code || data.code === "ROUTE_NOT_FOUND"))) return "compatibility";
  if (status === 409 && data?.code === "DAILY_READING_NOT_AVAILABLE") return "future";
  if (status === 409 && data?.code === "DAILY_READING_EXPIRED") return "unavailable";
  if (status === 404 && data?.code === "DAILY_READING_NOT_FOUND") return "unavailable";
  return null;
}
