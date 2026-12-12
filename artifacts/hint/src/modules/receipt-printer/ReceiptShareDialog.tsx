import { useScreenshotReceipt } from "../screenshot/screenshotSource";
import { resultLink } from "../screenshot/resultLink";
import { getMobilePlatform } from "../../lib/mobile/runtime";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ArrowLeft, Download, RotateCcw, Share2 } from "lucide-react";
import { Dialog, DialogPortal, DialogSurface, DialogTitle, DialogDescription } from "../../components/ui/dialog";
import { useLanguage } from "../../lib/i18n";
import { captureIdentityContext } from "../../lib/identity";
import { getDailyTarotDay } from "../../lib/dailyReceipts";
import { useCoverDecorations } from "../../lib/decorationCover";
import { historyClearVersion } from "../../lib/clearHistory";
import type { DailyReport } from "../home/types/home.types";
import type { LocalTarotReading } from "../readings/localTarotReadings";
import { buildTarotReceiptModel, createTarotReceiptBlob, shareTarotReceipt, saveTarotReceipt, type TarotReceiptModel } from "../tarot/logic/shareReceipt";
import { waitForReceiptFonts } from "./receiptWorkLine";
import { ReceiptPrinter } from "./ReceiptPrinter";
import { buildDailyReceiptModel } from "./receiptModel";
import { receiptText } from "./receiptStrings";
import { actionsNeedStacking } from "./receiptActionLayout";
import { DailyReceiptPaper } from "./DailyReceiptPaper";
import { ReceiptShareSky } from "./ReceiptShareSky";
import { getInitialHintTheme } from "../../components/app/theme";
import { HINT_PREFERENCES_UPDATED_EVENT } from "../../lib/preferences";
import { TarotReceiptPaper } from "./TarotReceiptPaper";
import { ReceiptReadingLetter } from "./ReceiptReadingLetter";
import { warmReceiptPrinterPictures } from "./receiptPrinterPictures";

function subscribeTheme(listener: () => void) {
  window.addEventListener(HINT_PREFERENCES_UPDATED_EVENT, listener);
  window.addEventListener("storage", listener);
  return () => { window.removeEventListener(HINT_PREFERENCES_UPDATED_EVENT, listener); window.removeEventListener("storage", listener); };
}

/** How long after Skip is pressed a tap on the control that replaces it is still that same tap. */
export const SKIP_TAP_TAIL_MS = 600;

export type ReceiptSource = { kind: "tarot"; reading: LocalTarotReading } | { kind: "daily"; report: DailyReport };
function Paper({ model }: { model: TarotReceiptModel }) {
  if (model.kind === "daily") return <DailyReceiptPaper model={model} />;
  return <TarotReceiptPaper model={model} />;
}

export function ReceiptShareDialog({ source, onClose }: { source: ReceiptSource; onClose: () => void }) {
  const { language } = useLanguage();
  useCoverDecorations();
  const theme = useSyncExternalStore(subscribeTheme, getInitialHintTheme, () => "dark" as const);
  const text = (key: Parameters<typeof receiptText>[1]) => receiptText(language, key);
  const [snapshot] = useState(() => structuredClone(source));
  const [identity] = useState(captureIdentityContext);
  const opener = useRef(document.activeElement instanceof HTMLElement ? document.activeElement : null);
  // Keep the share scene inside the shell for its safe areas and focus handling.
  const [portalContainer] = useState(() => document.querySelector<HTMLElement>(".hint-app-shell-root") ?? undefined);
  // The page behind this opaque screen is hidden while it is open (receipt-printer.css). Closing uncovers it in
  // the same commit, before focus is handed back to the opener, and keeps transitions off for two more frames.
  useLayoutEffect(() => {
    if (!portalContainer) return;
    const shell = portalContainer, marker = "data-receipt-share-open";
    shell.setAttribute(marker, "covered");
    return () => {
      shell.setAttribute(marker, "releasing");
      let frames = 0;
      const release = () => {
        // Another receipt may have opened meanwhile and owns the marker now.
        if (shell.getAttribute(marker) !== "releasing") return;
        if (++frames < 2) requestAnimationFrame(release); else shell.removeAttribute(marker);
      };
      requestAnimationFrame(release);
    };
  }, [portalContainer]);
  const [includeDailyScores] = useState(() => snapshot.kind === "daily" && snapshot.report.date === getDailyTarotDay());
  const [clearVersion] = useState(() => historyClearVersion(identity.owner));
  const printerStage = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (snapshot.kind === "tarot") printerStage.current?.focus({ preventScroll: true });
  }, [snapshot.kind]);
  const [attempt, setAttempt] = useState(0);
  const [printedKey, setPrintedKey] = useState<number | null>(null);
  const [skippedKey, setSkippedKey] = useState<number | null>(null);
  const [image, setImage] = useState<{ blob: Blob; model: TarotReceiptModel; attempt: number } | null>(null);
  const [error, setError] = useState<"retry" | "shareError" | "saveError" | "savePermission" | null>(null);
  const [status, setStatus] = useState<"idle" | "busy" | "shared" | "downloaded" | "savedPhotos">("idle");
  const closeRef = useRef(onClose); closeRef.current = onClose;
  const shareAbort = useRef<AbortController | null>(null);
  const skipButton = useRef<HTMLButtonElement>(null);
  const retryButton = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    // On long spreads the recovery action sits below the visible paper.
    if (!error) return;
    retryButton.current?.focus({ preventScroll: true });
    retryButton.current?.parentElement?.scrollIntoView?.({ block: "nearest" });
  }, [error]);
  const skipPressedAt = useRef(-Infinity);
  const [saving, setSaving] = useState(false);
  const [reading, setReading] = useState(false);
  // Side by side, an action is about a third of the screen wide. With enlarged text a long word (Spanish
  // "Compartir") no longer fits that and would be cut in two, so the actions take a full row each instead.
  // Held in state: the dialog's portal mounts the row a render after this component.
  const [actionsRow, setActionsRow] = useState<HTMLDivElement | null>(null);
  const [actionsStacked, setActionsStacked] = useState(false);
  useLayoutEffect(() => {
    const row = actionsRow, pen = row && document.createElement("canvas").getContext("2d");
    if (!row || !pen) return;
    const px = (value: string) => Number.parseFloat(value) || 0;
    const check = () => setActionsStacked(actionsNeedStacking(row.clientWidth, [...row.querySelectorAll("button")].map(button => {
      const style = getComputedStyle(button), spacing = px(style.letterSpacing);
      return {
        text: style.textTransform === "uppercase" ? (button.textContent ?? "").toUpperCase() : button.textContent ?? "",
        fontSize: px(style.fontSize) || 16,
        inset: px(style.paddingLeft) + px(style.paddingRight) + px(style.borderLeftWidth) + px(style.borderRightWidth),
        measure: word => { pen.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`; return pen.measureText(word).width + spacing * word.length; },
      };
    })));
    check();
    // Text size, screen width and late-loading fonts all change what fits.
    const observer = new ResizeObserver(check);
    observer.observe(row);
    for (const button of row.querySelectorAll("button")) observer.observe(button);
    let active = true;
    void document.fonts?.ready.then(() => { if (active) check(); });
    return () => { active = false; observer.disconnect(); };
  }, [actionsRow, language]);
  const { model, invalid } = useMemo(() => {
    try {
      const value = snapshot.kind === "tarot"
        ? buildTarotReceiptModel(snapshot.reading, false, undefined, language)
        : buildDailyReceiptModel(snapshot.report, language, includeDailyScores);
      return { model: { ...value, theme }, invalid: false };
    } catch { return { model: null, invalid: true }; }
  }, [snapshot, language, includeDailyScores, theme]);
  const [printRun, setPrintRun] = useState({ model, attempt, key: 0 });
  // Each model transition is a new run, including bright -> dark -> bright.
  if (printRun.model !== model || printRun.attempt !== attempt) {
    setPrintRun({ model, attempt, key: printRun.key + 1 });
  }
  const printKey = printRun.key;
  const activePrintKey = useRef(printKey); activePrintKey.current = printKey;
  const printed = printedKey === printKey;
  const currentImage = image?.model === model && image.attempt === attempt ? image : null;
  // A prepared image starts this run automatically; replay reuses the same image.
  const started = Boolean(currentImage);
  // Offer the reading view once the printed letter and its image are ready.
  const canRead = Boolean(currentImage) && printed && Boolean(model);
  const showReading = reading && canRead;
  // On a phone Skip answers the finger going down: while the paper feeds the page is busy, and a tap that waits
  // for its click can arrive after printing has ended, when "Read letter" stands in Skip's place.
  function skipPrinting(touch = false) {
    if (touch) skipPressedAt.current = performance.now();
    setSkippedKey(printKey);
  }
  function toggleReading() {
    // The tail of the tap that skipped must not also open the letter.
    if (performance.now() - skipPressedAt.current < SKIP_TAP_TAIL_MS) return;
    const viewport = printerStage.current?.closest<HTMLElement>(".receipt-share-scroll");
    if (viewport) viewport.scrollTop = 0;
    setReading(value => !value);
  }
  function assertCurrent() {
    identity.assertCurrent();
    if (historyClearVersion(identity.owner) !== clearVersion) throw new DOMException("Reading cleared", "AbortError");
    if (snapshot.kind === "tarot" && snapshot.reading.anonId !== identity.owner) throw new DOMException("Different profile", "AbortError");
  }
  useEffect(() => {
    const check = () => { try { assertCurrent(); } catch { closeRef.current(); } };
    identity.signal.addEventListener("abort", check);
    window.addEventListener("storage", check);
    check();
    return () => { identity.signal.removeEventListener("abort", check); window.removeEventListener("storage", check); shareAbort.current?.abort(); };
  }, [identity, clearVersion]);
  useEffect(() => {
    const controller = new AbortController();
    shareAbort.current?.abort(); shareAbort.current = null;
    setImage(null); setStatus("idle"); setError(null);
    if (!model || invalid) { setError("retry"); return; }
    // Only preparation has a deadline. A user may keep the native share sheet open.
    const timer = window.setTimeout(() => {
      controller.abort();
      setError("retry");
    }, 20_000);
    void (async () => {
      try {
        assertCurrent();
        await waitForReceiptFonts(controller.signal);
        if (controller.signal.aborted) return;
        const blob = await createTarotReceiptBlob(model, { signal: controller.signal });
        if (controller.signal.aborted) return;
        assertCurrent();
        setImage({ blob, model, attempt });
      } catch (err) {
        if (controller.signal.aborted) return;
        if (err instanceof DOMException && err.name === "AbortError") { closeRef.current(); return; }
        setError("retry");
      } finally {
        window.clearTimeout(timer);
      }
    })();
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [model, attempt, invalid]);
  const fileName = `hint-${snapshot.kind}.png`;
  async function share() {
    if (!currentImage || !printed || shareAbort.current) return;
    const controller = new AbortController(); shareAbort.current = controller;
    try {
      assertCurrent(); setSaving(false); setError(null); setStatus("busy");
      const url = getMobilePlatform() === "ios" ? resultLink(snapshot) : null;
      const outcome = await shareTarotReceipt(currentImage.blob, fileName, { signal: controller.signal, language, ...(url ? { url } : {}) });
      if (controller.signal.aborted || shareAbort.current !== controller) return;
      assertCurrent(); setStatus(outcome === "cancelled" ? "idle" : outcome === "saved" ? "downloaded" : "shared");
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err instanceof DOMException && err.name === "AbortError") { closeRef.current(); return; }
      setError("shareError"); setStatus("idle");
    } finally { if (shareAbort.current === controller) shareAbort.current = null; }
  }
  async function save() {
    if (!currentImage || !printed || shareAbort.current) return;
    const controller = new AbortController(); shareAbort.current = controller;
    try {
      assertCurrent(); setSaving(true); setError(null); setStatus("busy");
      const outcome = await saveTarotReceipt(currentImage.blob, fileName, { signal: controller.signal });
      if (controller.signal.aborted || shareAbort.current !== controller) return;
      assertCurrent(); setStatus(outcome === "photos" ? "savedPhotos" : "downloaded");
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err instanceof DOMException && err.name === "AbortError") { closeRef.current(); return; }
      setError(typeof err === "object" && err !== null && "code" in err && err.code === "PHOTO_PERMISSION_DENIED" ? "savePermission" : "saveError");
      setStatus("idle");
    } finally { if (shareAbort.current === controller) shareAbort.current = null; }
  }
  function replay() {
    setReading(false);
    const viewport = printerStage.current?.closest<HTMLElement>(".receipt-share-scroll");
    if (viewport) viewport.scrollTop = 0;
    printerStage.current?.focus({ preventScroll: true });
    const nextRun = { ...printRun, key: printRun.key + 1 };
    setPrintedKey(null); setSkippedKey(null); setStatus("idle"); setPrintRun(nextRun);
    if (error === "saveError" || error === "savePermission" || error === "shareError") setError(null);
  }
  useScreenshotReceipt(() => ({
    source: snapshot,
    replay: () => {
      // The original printer may have closed while the banner was visible.
      if (!printerStage.current?.isConnected) return false;
      replay();
      return true;
    },
  }));
  const footerMessage = status === "busy" ? text(saving ? "saving" : "sharing") : status === "shared" ? text("shared") : status === "savedPhotos" ? text("savedPhotos") : status === "downloaded" ? text("downloaded") : printed && !currentImage && !error ? text("preparing") : printed && !error ? text("ready") : "";
  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}><DialogPortal container={portalContainer}>
    <DialogSurface className="receipt-share-dialog" data-hint-theme={theme} data-receipt-kind={snapshot.kind} data-testid="receipt-share-dialog" onCloseAutoFocus={event => { event.preventDefault(); if (opener.current?.isConnected) opener.current.focus({ preventScroll: true }); }}>
      {theme === "dark" && <ReceiptShareSky />}
      <header className="receipt-share-header"><button type="button" onClick={onClose} aria-label={text("close")}><ArrowLeft size={22} /></button><div><DialogTitle>{text("title")}</DialogTitle><DialogDescription>{text(started || error ? "subtitle" : "preparing")}</DialogDescription></div></header>
      <div className="receipt-share-body">
        {model && started && !printed && <button ref={skipButton} type="button" className="receipt-share-skip" disabled={status === "busy"} onPointerDown={event => { if (event.pointerType !== "mouse") skipPrinting(true); }} onClick={() => skipPrinting()}>{text("skipAnimation")}</button>}
        {canRead && <button type="button" className="receipt-share-skip" disabled={status === "busy"} onClick={toggleReading}>{text(showReading ? "showReceipt" : "readLetter")}</button>}
        <div className="receipt-share-scroll">
          <div ref={printerStage} className="receipt-share-printer-stage" tabIndex={-1} role="group" aria-label={text("title")} style={showReading ? { display: "none" } : undefined}>{model && <ReceiptPrinter key={printKey} theme={theme} started={started} skip={skippedKey === printKey} variant={model.kind === "daily" ? "daily" : "tarot"} onPrintComplete={() => { if (!started || activePrintKey.current !== printKey) return; setPrintedKey(printKey); if (document.activeElement === skipButton.current) printerStage.current?.focus({ preventScroll: true }); }} disabled={status === "busy"}><Paper model={model} /></ReceiptPrinter>}</div>
          {showReading && model && <ReceiptReadingLetter model={model} />}
          {error && <div className="receipt-share-error" role="alert"><p>{text(error)}</p><button ref={retryButton} type="button" disabled={status === "busy" || ((error === "shareError" || error === "saveError" || error === "savePermission") && (!currentImage || !printed))} onClick={() => { if (error === "shareError") void share(); else if (error === "saveError" || error === "savePermission") void save(); else setAttempt(value => value + 1); }}>{text("tryAgain")}</button></div>}
        </div>
      </div>
      {started && !printed && !error && <p className="sr-only" role="status">{text("printing")}</p>}
      <footer className="receipt-share-footer" aria-hidden={!printed} style={{ visibility: printed ? "visible" : "hidden" }}>
        {footerMessage && <p role="status">{footerMessage}</p>}
        <div ref={setActionsRow} data-stacked={actionsStacked ? "true" : undefined}><button type="button" disabled={!started || status === "busy"} onClick={replay}><RotateCcw size={16} aria-hidden="true" />{text("replay")}</button><button type="button" disabled={!currentImage || !printed || status === "busy"} onClick={() => void save()}><Download size={16} aria-hidden="true" />{text("save")}</button><button type="button" disabled={!currentImage || !printed || status === "busy"} onClick={() => void share()}><Share2 size={16} aria-hidden="true" />{text("share")}</button></div>
      </footer>
    </DialogSurface>
  </DialogPortal></Dialog>;
}

export function DailyReceiptButton({ report, disabled = false, compact = false }: { report: DailyReport; disabled?: boolean; compact?: boolean }) {
  const { language } = useLanguage();
  const [source, setSource] = useState<ReceiptSource | null>(null);
  useScreenshotReceipt(() => disabled ? null : { source: { kind: "daily", report } });
  // Decode the printer's pictures while the button waits to be tapped, so opening the share screen stays light.
  const theme = useSyncExternalStore(subscribeTheme, getInitialHintTheme, () => "dark" as const);
  useEffect(() => disabled ? undefined : warmReceiptPrinterPictures(theme), [disabled, theme]);
  return <><button type="button" className={`receipt-share-trigger${compact ? " receipt-share-trigger--compact" : ""}`} aria-label={compact ? receiptText(language, "share") : undefined} title={compact ? receiptText(language, "share") : undefined} disabled={disabled} onClick={event => { event.currentTarget.focus({ preventScroll: true }); setSource({ kind: "daily", report: structuredClone(report) }); }}><Share2 size={16} aria-hidden="true" />{!compact && receiptText(language, "share")}</button>{source && <ReceiptShareDialog source={source} onClose={() => setSource(null)} />}</>;
}
