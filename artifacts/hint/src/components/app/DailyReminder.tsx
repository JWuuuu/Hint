import { useEffect, useState } from "react";
import { Dialog, DialogDescription, DialogOverlay, DialogPortal, DialogSurface, DialogTitle } from "../ui/dialog";
import { useLanguage, type HintLanguage } from "../../lib/i18n";
import { subscribeToDailyReceiptFallbacks } from "../../lib/dailyReceipts";
import { useDailyTarotDay } from "../../lib/useDailyTarotDay";
import { addNativeAppStateListener } from "../../lib/mobile/appLifecycle";
import {
  changeReminder, openReminderSettings, readReminder, refreshReminders, reminderPermission,
} from "../../lib/mobile/dailyReminder";
import "./daily-reminder.css";

type Copy = {
  label: string; title: string; detail: string; time: string; confirm: string; later: string;
  denied: string; settings: string; error: string; done: string;
};
export const reminderCopy: Record<HintLanguage, Copy> = {
  en: {
    label: "Daily reminder", title: "A reminder for tomorrow?",
    detail: "Choose a time for a daily nudge. Your card and letter stay private.",
    time: "Reminder time", confirm: "Remind me", later: "Not now", done: "Done",
    denied: "Notifications are off for Hint.", settings: "Open Settings", error: "Couldn’t update the reminder. Try again.",
  },
  zh: {
    label: "每日提醒", title: "明天要提醒你吗？", detail: "选个每天提醒你的时间。通知不会显示牌面或信的内容。",
    time: "提醒时间", confirm: "提醒我", later: "暂时不用", done: "完成",
    denied: "Hint 的通知已关闭。", settings: "打开设置", error: "无法更新提醒，请重试。",
  },
  es: {
    label: "Recordatorio diario", title: "¿Te aviso mañana?", detail: "Elige una hora para el aviso diario. Tu carta y tu mensaje seguirán siendo privados.",
    time: "Hora del aviso", confirm: "Recuérdamelo", later: "Ahora no", done: "Listo",
    denied: "Las notificaciones de Hint están desactivadas.", settings: "Abrir Ajustes", error: "No se pudo actualizar el aviso. Inténtalo de nuevo.",
  },
  ja: {
    label: "毎日のリマインダー", title: "明日もお知らせしますか？", detail: "毎日お知らせする時刻を選べます。カードや手紙の内容は通知に表示されません。",
    time: "通知時刻", confirm: "通知する", later: "今はしない", done: "完了",
    denied: "Hintの通知はオフです。", settings: "設定を開く", error: "通知を更新できませんでした。もう一度お試しください。",
  },
  ko: {
    label: "매일 알림", title: "내일도 알려드릴까요?", detail: "매일 알림을 받을 시간을 골라 주세요. 카드와 편지 내용은 알림에 표시되지 않아요.",
    time: "알림 시간", confirm: "알려 주세요", later: "나중에", done: "완료",
    denied: "Hint 알림이 꺼져 있어요.", settings: "설정 열기", error: "알림을 변경하지 못했어요. 다시 시도해 주세요.",
  },
};

function onReturn(refresh: () => void) {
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

export function useReminderAccess() {
  const [permission, setPermission] = useState<"prompt" | "denied" | "granted">();
  const [error, setError] = useState(false);
  useEffect(() => {
    let live = true;
    const check = () => {
      void reminderPermission().then(state => {
        if (live) { setPermission(state); setError(false); }
      }, () => { if (live) setError(true); });
    };
    check();
    const stop = onReturn(check);
    return () => { live = false; stop(); };
  }, []);
  return { permission, setPermission, error, setError };
}

export function DailyReminderSheet({ onClose }: { onClose: () => void }) {
  const { language } = useLanguage();
  const copy = reminderCopy[language];
  const [time, setTime] = useState(() => readReminder().time);
  const [busy, setBusy] = useState(false);
  const { permission, setPermission, error, setError } = useReminderAccess();
  const denied = permission === "denied";
  async function confirm() {
    if (busy) return;
    setBusy(true);
    setError(false);
    try {
      if (denied) await openReminderSettings();
      else {
        const result = await changeReminder(true, time, language);
        setPermission(result);
        if (result === "granted") onClose();
      }
    } catch { setError(true); }
    finally { setBusy(false); }
  }
  return <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}>
    <DialogPortal>
      <DialogOverlay className="daily-reminder-shade" />
      <DialogSurface className="daily-reminder-sheet" onOpenAutoFocus={event => {
        event.preventDefault();
        document.getElementById("daily-reminder-title")?.focus();
      }}>
        <DialogTitle className="font-serif" tabIndex={-1}><span tabIndex={-1} id="daily-reminder-title">
          {denied ? copy.label : copy.title}
        </span></DialogTitle>
        <DialogDescription>{denied ? copy.denied : copy.detail}</DialogDescription>
        {!denied && <label>{copy.time}
          <input type="time" value={time} onChange={event => setTime(event.target.value)} />
        </label>}
        {error && <p role="alert">{copy.error}</p>}
        <button type="button" disabled={busy || !time} onClick={confirm}>{denied ? copy.settings : copy.confirm}</button>
        <button type="button" disabled={busy} onClick={onClose}>{denied ? copy.done : copy.later}</button>
      </DialogSurface>
    </DialogPortal>
  </Dialog>;
}
