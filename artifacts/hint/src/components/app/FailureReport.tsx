import { useEffect, useRef, useState } from "react";
import { Copy } from "lucide-react";
import { useLanguage, type HintLanguage } from "../../lib/i18n";
import { copyFailureReport, hasFailureReport, takePreviousCrash } from "../../lib/mobile/failureReport";
import { Dialog, DialogPortal, DialogOverlay, DialogSurface, DialogTitle, DialogDescription } from "../ui/dialog";
import "./room-visits.css";

type CopyText = {
  prompt: string; detail: string; copy: string; copied: string; failed: string; later: string; done: string;
};

const words: Record<HintLanguage, CopyText> = {
  en: {
    prompt: "Hint closed unexpectedly last time. Copy a report?",
    detail: "Includes app and device details, language, time, screens and recent errors. Your words stay private. Nothing is sent.",
    copy: "Copy report", copied: "Report copied. Share it when you’re ready.", failed: "Couldn’t copy the report. Please try again.",
    later: "Not now", done: "Done",
  },
  zh: {
    prompt: "上次 Hint 意外关闭了。要复制一份报告吗？",
    detail: "报告包含应用和设备信息、语言、时间、页面及最近的错误，不含你写下的内容。不会自动发送。",
    copy: "复制报告", copied: "报告已复制，是否分享由你决定。", failed: "暂时无法复制报告，请再试一次。",
    later: "暂时不用", done: "完成",
  },
  es: {
    prompt: "Hint se cerró de forma inesperada la última vez. ¿Quieres copiar un informe?",
    detail: "Incluye datos de la app y del dispositivo, idioma, hora, pantallas y errores recientes. Tus palabras quedan en privado. No se envía nada.",
    copy: "Copiar informe", copied: "Informe copiado. Compártelo cuando quieras.", failed: "No se pudo copiar el informe. Inténtalo de nuevo.",
    later: "Ahora no", done: "Listo",
  },
  ja: {
    prompt: "前回、Hintが予期せず終了しました。レポートをコピーしますか？",
    detail: "アプリと端末の情報、言語、日時、画面名、最近のエラーが含まれます。あなたの言葉は含まれません。自動で送信されることはありません。",
    copy: "レポートをコピー", copied: "レポートをコピーしました。必要なときに共有できます。", failed: "コピーできませんでした。もう一度お試しください。",
    later: "今はしない", done: "完了",
  },
  ko: {
    prompt: "지난번에 Hint가 예기치 않게 종료됐어요. 보고서를 복사할까요?",
    detail: "앱과 기기 정보, 언어, 시간, 화면 이름과 최근 오류가 담겨요. 남겨 주신 글은 포함되지 않아요. 자동으로 전송되지 않아요.",
    copy: "보고서 복사", copied: "보고서를 복사했어요. 원하실 때 공유하세요.", failed: "복사하지 못했어요. 다시 시도해 주세요.",
    later: "나중에", done: "완료",
  },
};

function useReportCopy() {
  const { language } = useLanguage();
  const [state, setState] = useState<"idle" | "busy" | "copied" | "failed">("idle");
  const copy = words[language];
  async function copyReport() {
    if (state === "busy") return;
    setState("busy");
    try {
      await copyFailureReport(language);
      setState("copied");
    } catch { setState("failed"); }
  }
  const status = state === "copied" || state === "failed" ? copy[state] : "";
  return { copy, copyReport, status, busy: state === "busy", copied: state === "copied" };
}

export function CopyReportRow() {
  const { copy, copyReport, status, busy } = useReportCopy();
  if (!hasFailureReport()) return null;
  return <div>
    <button type="button" className="me-settings-row" disabled={busy} onClick={copyReport}
      aria-label={copy.copy} aria-describedby="hint-report-detail">
      <span className="me-setting-icon" aria-hidden="true"><Copy size={18} strokeWidth={1.5} /></span>
      <span className="me-row-copy">
        <strong>{copy.copy}</strong>
        <span id="hint-report-detail">{copy.detail}</span>
      </span>
    </button>
    <p role="status" className="px-4 pb-3 text-sm empty:hidden">{status}</p>
  </div>;
}

export function CrashReportPrompt() {
  const [open, setOpen] = useState(false);
  const check = useRef<Promise<boolean> | null>(null);
  const { copy, copyReport, status, busy, copied } = useReportCopy();
  useEffect(() => {
    let active = true;
    check.current ??= takePreviousCrash();
    void check.current.then(crashed => { if (active && crashed) setOpen(true); });
    return () => { active = false; };
  }, []);

  if (!open) return null;
  return <Dialog open onOpenChange={setOpen}>
    <DialogPortal>
      <DialogOverlay className="hint-room-exit-overlay" data-reduced="true" />
      <DialogSurface className="hint-room-exit-panel" data-reduced="true">
        <DialogTitle className="hint-room-exit-title">{copy.prompt}</DialogTitle>
        <DialogDescription className="mb-4 text-base leading-relaxed">{copy.detail}</DialogDescription>
        <p role="status" className="mb-3">{status}</p>
        <div className="hint-room-exit-actions">
          <button type="button" onClick={() => setOpen(false)}>{copied ? copy.done : copy.later}</button>
          {!copied && <button type="button" data-primary disabled={busy} onClick={copyReport}>{copy.copy}</button>}
        </div>
      </DialogSurface>
    </DialogPortal>
  </Dialog>;
}
