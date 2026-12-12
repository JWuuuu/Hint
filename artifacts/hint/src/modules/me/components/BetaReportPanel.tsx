import { useEffect, useState } from "react";
import { useLanguage } from "../../../lib/i18n";
import { readBetaReport, setBetaReport } from "../../../lib/betaReport";

const copy = {
  en: ["Beta diagnostics", "Keep 35 days of usage, store test and error counts on this phone for this build. Includes a random report ID. No reading text. Nothing is sent automatically. Turning this off deletes the report.", "Review report", "Copy report", "Copied", "Could not save. Try again."],
  zh: ["测试诊断", "在本机保存此版本最近 35 天的使用、模拟购买与错误次数，以及随机报告编号。不含解读内容，不会自动发送。关闭后删除报告。", "查看报告", "复制报告", "已复制", "保存失败，请重试。"],
  es: ["Diagnóstico beta", "Guarda en este teléfono hasta 35 días de uso, compras de prueba y errores de esta versión con un ID aleatorio. Sin textos ni envío automático. Desactivarlo borra el informe.", "Ver informe", "Copiar informe", "Copiado", "No se pudo guardar. Vuelve a intentarlo."],
  ja: ["ベータ版の診断", "このバージョンの使用、購入テスト、エラーの回数をランダムな ID とともに端末に35日間保存します。鑑定文は含まず自動送信もしません。オフにすると削除されます。", "レポートを見る", "コピー", "コピーしました", "保存できません。もう一度お試しください。"],
  ko: ["베타 진단", "이 버전의 사용, 테스트 구매 및 오류 횟수를 임의 ID와 함께 기기에 35일간 저장합니다. 리딩 내용은 포함되지 않으며 자동 전송되지 않습니다. 끄면 삭제됩니다.", "보고서 확인", "복사", "복사됨", "저장하지 못했습니다. 다시 시도하세요."],
};

export function BetaReportPanel() {
  const { language } = useLanguage();
  const [title, detail, review, copyLabel, copied, failure] = copy[language];
  const [enabled, setEnabled] = useState(() => !!readBetaReport());
  const [preview, setPreview] = useState<{ sample: string; text: string } | null>(null);
  const [message, setMessage] = useState("");
  useEffect(() => {
    const sync = () => {
      const report = readBetaReport();
      setEnabled(Boolean(report));
      if (preview && preview.sample !== report?.sample) {
        setPreview(null);
        setMessage("");
      }
    };
    window.addEventListener("storage", sync);
    window.addEventListener("hint:identity-changed", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("hint:identity-changed", sync);
    };
  }, [preview]);
  return <section className="px-4 py-3 text-sm">
    <label className="flex min-h-11 items-center gap-3">
      <input type="checkbox" checked={enabled} onChange={() => {
        setPreview(null);
        if (!setBetaReport(!enabled)) { setMessage(failure); return; }
        setMessage(""); setEnabled(!enabled);
      }} />{title}
    </label>
    <p>{detail}</p>
    {enabled && <button type="button" className="min-h-11 underline" onClick={() => {
      setMessage("");
      const report = readBetaReport();
      if (!report) { setMessage(failure); setPreview(null); return; }
      setPreview({ sample: report.sample, text: JSON.stringify({ ...report, exported: new Date().toISOString().slice(0, 10) }) });
    }}>{review}</button>}
    {preview && <>
      <textarea className="w-full text-base" readOnly rows={5} aria-label={review} value={preview.text} />
      <button type="button" className="min-h-11 underline" onClick={async () => {
        const report = readBetaReport();
        if (report?.sample !== preview.sample) {
          setPreview(null);
          setEnabled(Boolean(report));
          setMessage("");
          return;
        }
        try {
          await navigator.clipboard.writeText(preview.text);
          if (readBetaReport()?.sample === preview.sample) setMessage(copied);
        }
        catch { setMessage(failure); }
      }}>{copyLabel}</button>
    </>}
    {message && <p role="status">{message}</p>}
  </section>;
}
