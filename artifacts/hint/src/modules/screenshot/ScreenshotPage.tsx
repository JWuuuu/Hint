import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, Check, Download, Link2, Printer, Share } from "lucide-react";
import { Dialog, DialogDescription, DialogPortal, DialogSurface, DialogTitle } from "../../components/ui/dialog";
import { useCoverDecorations } from "../../lib/decorationCover";
import { getDailyTarotDay } from "../../lib/dailyReceipts";
import { useLanguage } from "../../lib/i18n";
import { screenshotImage } from "../../lib/mobile/screenshot";
import { getInitialHintTheme } from "../../components/app/theme";
import { ReceiptPrinter } from "../receipt-printer/ReceiptPrinter";
import { ReceiptReadingLetter } from "../receipt-printer/ReceiptReadingLetter";
import { ReceiptLauncher } from "../receipt-printer/ReceiptLauncher";
import { ReceiptShareSky } from "../receipt-printer/ReceiptShareSky";
import { buildDailyReceiptModel } from "../receipt-printer/receiptModel";
import { receiptText, type ReceiptString } from "../receipt-printer/receiptStrings";
import { buildTarotReceiptModel, createTarotReceiptBlob, saveTarotReceipt, shareTarotReceipt } from "../tarot/logic/shareReceipt";
import type { Capture } from "./ScreenshotHost";
import { downloadAddress, resultLink, sharedResultLink, type SharedResult } from "./resultLink";
import { sharedReading } from "./sharedReading";
import { screenshotText } from "./screenshotText";

type Props = { shot: Capture | null; received: SharedResult | null; onClose: () => void };

function Surface({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const { language } = useLanguage();
  const [theme] = useState(getInitialHintTheme);
  const heading = useRef<HTMLHeadingElement>(null);
  useCoverDecorations();
  return <Dialog open onOpenChange={value => { if (!value) onClose(); }}>
    <DialogPortal container={document.querySelector<HTMLElement>(".hint-app-shell-root") ?? undefined}>
      <DialogSurface aria-describedby={undefined} className="hint-shot" data-hint-theme={theme} onOpenAutoFocus={event => {
        event.preventDefault();
        heading.current?.focus({ preventScroll: true });
      }}>
        {theme === "dark" && <ReceiptShareSky />}
        <header>
          <button type="button" onClick={onClose} aria-label={receiptText(language, "close")}><ArrowLeft size={22} /></button>
          <DialogTitle ref={heading} tabIndex={-1}>{title}</DialogTitle>
          <DialogDescription className="sr-only">{receiptText(language, "subtitle")}</DialogDescription>
        </header>
        <div className="hint-shot-scroll">{children}</div>
      </DialogSurface>
    </DialogPortal>
  </Dialog>;
}

export default function ScreenshotPage({ shot, received, onClose }: Props) {
  const { language } = useLanguage();
  if (received) return <Surface title={screenshotText(language, "received")} onClose={onClose}>
    <ReceiptReadingLetter model={{ ...sharedReading(received, language), theme: getInitialHintTheme() }} />
  </Surface>;
  return shot && <ShareCapture shot={shot} onClose={onClose} />;
}

function ShareCapture({ shot, onClose }: { shot: Capture; onClose: () => void }) {
  const { language } = useLanguage();
  const text = (key: Parameters<typeof screenshotText>[1]) => screenshotText(language, key);
  const label = (key: ReceiptString) => receiptText(language, key);
  const source = shot.receipt?.source ?? null;
  const url = shot.shared ? sharedResultLink(shot.shared) : resultLink(source);
  const result = url && url !== downloadAddress();
  const [image, setImage] = useState<{ blob: Blob; src: string } | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [printing, setPrinting] = useState(false);
  const operation = useRef<AbortController | null>(null);
  const rawImage = useRef<Promise<Blob> | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    operation.current = controller;
    const { signal } = controller;
    let src: string | undefined;
    async function prepare() {
      try {
        shot.identity.assertCurrent();
        // Keep questions and conversations out of the image as well as the URL.
        const model = shot.shared ? sharedReading(shot.shared, language)
          : source?.kind === "tarot"
          ? buildTarotReceiptModel(source.reading, false, undefined, language)
          : source ? buildDailyReceiptModel(source.report, language, source.report.date === getDailyTarotDay()) : null;
        const blob = model
          ? await createTarotReceiptBlob({ ...model, theme: getInitialHintTheme() }, { signal })
          : await (rawImage.current ??= screenshotImage(shot.id));
        if (signal.aborted) return;
        shot.identity.assertCurrent();
        src = URL.createObjectURL(blob);
        setImage({ blob, src });
      } catch {
        if (!signal.aborted) setMessage(screenshotText(language, "failed"));
      }
    }
    void prepare();
    return () => { controller.abort(); if (src) URL.revokeObjectURL(src); };
  }, [language, shot, source]);

  async function perform(action: "share" | "save" | "copy") {
    const signal = operation.current?.signal;
    if (!signal || signal.aborted || busy) return;
    setBusy(true);
    setMessage("");
    try {
      shot.identity.assertCurrent();
      if (action === "copy" && url) {
        await navigator.clipboard.writeText(url);
        if (!signal.aborted) setMessage(text("copied"));
      } else if (image && action === "save") {
        await saveTarotReceipt(image.blob, "hint.png", { signal });
        if (!signal.aborted) setMessage(label("savedPhotos"));
      } else if (image) {
        const outcome = await shareTarotReceipt(image.blob, "hint.png", {
          language, signal, url: url ?? undefined, imageTitle: source || shot.shared ? undefined : text("title"),
        });
        if (!signal.aborted && outcome === "shared") setMessage(label("shared"));
      }
    } catch (error) {
      if (signal.aborted) return;
      const denied = error && typeof error === "object" && "code" in error && error.code === "PHOTO_PERMISSION_DENIED";
      setMessage(action === "copy" ? text("copyError") : label(denied ? "savePermission" : action === "save" ? "saveError" : "shareError"));
    } finally { if (!signal.aborted) setBusy(false); }
  }

  function print() {
    if (shot.receipt?.replay?.()) onClose();
    else setPrinting(true);
  }
  if (printing && source) return <ReceiptLauncher source={source} onClose={onClose} />;
  if (printing && image) return <PrintScreenshot receipt={Boolean(shot.shared)} image={image.src} onClose={() => setPrinting(false)} />;
  return <Surface title={text("title")} onClose={onClose}>
    <div className="hint-shot-content">
      <div className="hint-shot-grid">
        <div className="hint-shot-preview">
          {image ? <img src={image.src} alt={source || shot.shared ? label("previewAlt") : text("banner")} />
            : <p>{message || label("preparing")}</p>}
        </div>
        <div className="hint-shot-actions">
          <button type="button" disabled={!image || busy} onClick={() => void perform("share")}>
            <Share size={22} /><span>{text("share")}<small>{text("places")}</small></span>
          </button>
          <button type="button" disabled={(!image && !source) || busy} onClick={print}>
            <Printer size={22} />{text("print")}
          </button>
          <button type="button" disabled={!image || busy} onClick={() => void perform("save")}>
            <Download size={22} />{label("save")}
          </button>
        </div>
      </div>
      {url && <button type="button" className="hint-shot-link" disabled={busy} onClick={() => void perform("copy")}>
        {message === text("copied") ? <Check size={19} /> : <Link2 size={19} />}
        <span>{text(result ? "link" : "download")}<small>{new URL(url).host}</small></span>
      </button>}
      <p className="hint-shot-note">{text(result ? "detail" : "check")}</p>
      <p role="status">{image && message}</p>
    </div>
  </Surface>;
}

function PrintScreenshot({ image, receipt, onClose }: { image: string; receipt: boolean; onClose: () => void }) {
  const { language } = useLanguage();
  const download = downloadAddress();
  const [skip, setSkip] = useState(false);
  const [complete, setComplete] = useState(false);
  return <Surface title={receiptText(language, "title")} onClose={onClose}>
    {!complete && <button type="button" className="receipt-share-skip" onPointerDown={() => setSkip(true)} onClick={() => setSkip(true)}>
      {receiptText(language, "skipAnimation")}
    </button>}
    <ReceiptPrinter started skip={skip} theme={getInitialHintTheme()} onPrintComplete={() => setComplete(true)}>
      {!receipt && <strong>HINT</strong>}
      <img className="hint-shot-print" src={image} alt={screenshotText(language, "banner")} />
      {!receipt && download && <small>{new URL(download).host}</small>}
    </ReceiptPrinter>
  </Surface>;
}
