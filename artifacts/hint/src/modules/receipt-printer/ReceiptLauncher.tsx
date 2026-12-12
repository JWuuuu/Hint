import { useEffect, useRef, useState } from "react";
import { useReceiptTheme } from "./useReceiptTheme";
import { useLanguage } from "../../lib/i18n";
import { captureIdentityContext } from "../../lib/identity";
import { historyClearVersion } from "../../lib/clearHistory";
import { afterPaint, preloadable } from "../../lib/preload";
import type { ReceiptSource } from "./ReceiptShareDialog";
import { warmReceiptPrinterPictures } from "./receiptPrinterPictures";
import { receiptText } from "./receiptStrings";

const printer = preloadable(() => import("./ReceiptShareDialog"));

export function useWarmReceipt(enabled: boolean) {
  const theme = useReceiptTheme();
  useEffect(() => {
    if (!enabled) return;
    const cancelCode = afterPaint(printer.warm);
    const cancelPictures = warmReceiptPrinterPictures(theme);
    return () => { cancelCode(); cancelPictures(); };
  }, [enabled, theme]);
}

// Keep the reading mounted if someone taps before the printer has warmed.
// A profile switch or history clear during the import invalidates that tap.
export function ReceiptLauncher({ source, onClose }: { source: ReceiptSource; onClose: () => void }) {
  const { language } = useLanguage();
  const [module, setModule] = useState(printer.current);
  const [failed, setFailed] = useState(false);
  const [request] = useState(() => {
    const identity = captureIdentityContext();
    return { source: structuredClone(source), identity, version: historyClearVersion(identity.owner) };
  });
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (module || failed) return;
    let cancelled = false;
    void printer.load().then(ready => {
      if (cancelled) return;
      try { request.identity.assertCurrent(); } catch { close.current(); return; }
      if (historyClearVersion(request.identity.owner) !== request.version) { close.current(); return; }
      setModule(ready);
    }, () => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [module, request, failed]);
  if (failed) return <div role="alert">
    {receiptText(language, "retry")}
    <button type="button" onClick={() => setFailed(false)}>{receiptText(language, "tryAgain")}</button>
    <button type="button" onClick={onClose}>{receiptText(language, "close")}</button>
  </div>;
  return module ? <module.ReceiptShareDialog source={request.source} onClose={onClose} /> : null;
}
