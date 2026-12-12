import { useScreenshotReceipt } from "../screenshot/screenshotSource";
import { useState } from "react";
import { Share2 } from "lucide-react";
import { useLanguage } from "../../lib/i18n";
import type { DailyReport } from "../home/types/home.types";
import type { ReceiptSource } from "./ReceiptShareDialog";
import { ReceiptLauncher, useWarmReceipt } from "./ReceiptLauncher";
import { receiptText } from "./receiptStrings";
import "./receipt-button.css";

export function DailyReceiptButton({ report, disabled = false, compact = false }: { report: DailyReport; disabled?: boolean; compact?: boolean }) {
  const { language } = useLanguage();
  const [source, setSource] = useState<ReceiptSource | null>(null);
  useScreenshotReceipt(() => disabled ? null : { source: { kind: "daily", report } });
  useWarmReceipt(!disabled);
  return <><button type="button" className={`receipt-share-trigger${compact ? " receipt-share-trigger--compact" : ""}`} aria-label={compact ? receiptText(language, "share") : undefined} title={compact ? receiptText(language, "share") : undefined} disabled={disabled} onClick={event => { event.currentTarget.focus({ preventScroll: true }); setSource({ kind: "daily", report }); }}><Share2 size={16} aria-hidden="true" />{!compact && receiptText(language, "share")}</button>{source && <ReceiptLauncher source={source} onClose={() => setSource(null)} />}</>;
}
