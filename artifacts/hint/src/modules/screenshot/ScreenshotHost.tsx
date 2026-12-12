import { lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { ImageUp, X } from "lucide-react";
import { useLocation } from "wouter";
import { useLanguage } from "../../lib/i18n";
import { captureIdentityContext } from "../../lib/identity";
import { historyClearVersion } from "../../lib/clearHistory";
import { firstScreenshot, screenshot } from "../../lib/mobile/screenshot";
import { currentResult, receiveResult, subscribeResult } from "./resultLink";
import { screenshotReceipt } from "./screenshotSource";
import { screenshotText } from "./screenshotText";
import { receiptText } from "../receipt-printer/receiptStrings";
import "./screenshot.css";

const ScreenshotPage = lazy(() => import("./ScreenshotPage"));
export const PROMPT_MS = 4000;

export type Capture = {
  shared: ReturnType<typeof currentResult>;
  id: string;
  receipt: ReturnType<typeof screenshotReceipt>;
  identity: ReturnType<typeof captureIdentityContext>;
  clearVersion: string;
};

function discard(id: string) {
  void screenshot.discard({ id }).catch(() => undefined);
}

export function ScreenshotHost() {
  const { language } = useLanguage();
  const [location] = useLocation();
  const received = useSyncExternalStore(subscribeResult, currentResult);
  const [prompt, setPrompt] = useState<Capture | null>(null);
  const [page, setPage] = useState<Capture | null>(null);
  const open = useRef(false);
  open.current = Boolean(page);

  useEffect(() => {
    let active = true;
    const handle = screenshot.addListener("screenshotTaken", ({ id }) => {
      if (!active || document.hidden || !id) return;
      const identity = captureIdentityContext();
      // A received letter can cover a different reading owned by this device.
      const shared = currentResult();
      const current = shared ? null : screenshotReceipt();
      const receipt = current && { ...current, source: structuredClone(current.source) };
      if (receipt?.source.kind === "tarot" && receipt.source.reading.anonId !== identity.owner) {
        discard(id);
        return;
      }
      if (receipt || shared) discard(id);
      const shot = { id, shared, receipt, identity, clearVersion: historyClearVersion(identity.owner) };
      if (!open.current && firstScreenshot()) {
        open.current = true;
        setPage(shot);
      } else {
        setPrompt(shot);
      }
    });
    void handle.catch(() => undefined);
    return () => {
      active = false;
      void handle.then(listener => listener.remove()).catch(() => undefined);
    };
  }, []);

  useEffect(() => {
    if (!prompt) return;
    const timer = window.setTimeout(() => setPrompt(null), PROMPT_MS);
    return () => window.clearTimeout(timer);
  }, [prompt]);

  // A tap promotes the same capture from prompt to page. Release it only
  // when neither surface owns it, including a replacement screenshot.
  const retained = useRef(new Set<string>());
  useEffect(() => {
    const ids = new Set([page, prompt].flatMap(shot => shot && !shot.receipt && !shot.shared ? [shot.id] : []));
    for (const id of retained.current) if (!ids.has(id)) discard(id);
    retained.current = ids;
  }, [page, prompt]);
  useEffect(() => () => { for (const id of retained.current) discard(id); }, []);

  useEffect(() => {
    const close = () => { setPage(null); setPrompt(null); };
    const check = () => {
      const shot = page ?? prompt;
      if (shot && (shot.identity.signal.aborted || historyClearVersion(shot.identity.owner) !== shot.clearVersion)) close();
    };
    const signal = (page ?? prompt)?.identity.signal;
    signal?.addEventListener("abort", close);
    window.addEventListener("storage", check);
    check();
    return () => { signal?.removeEventListener("abort", close); window.removeEventListener("storage", check); };
  }, [page, prompt]);
  useEffect(() => { setPage(null); setPrompt(null); }, [location, received]);

  const close = () => {
    setPrompt(null);
    if (page) setPage(null);
    else receiveResult(null);
  };
  const banner = prompt && <div className="hint-shot-prompt" role="status">
    <button type="button" onClick={() => { setPage(prompt); setPrompt(null); }}>
      <ImageUp size={19} aria-hidden />{screenshotText(language, "banner")}
    </button>
    <button type="button" onClick={() => setPrompt(null)} aria-label={receiptText(language, "close")}><X size={17} /></button>
  </div>;
  return <>
    {(page || received) && <Suspense fallback={null}>
      <ScreenshotPage key={page?.id ?? "result"} shot={page} received={page ? null : received} onClose={close} />
    </Suspense>}
    {banner && createPortal(banner, document.querySelector('[role="dialog"][data-state="open"]:not([aria-hidden="true"])') ?? document.body)}
  </>;
}
