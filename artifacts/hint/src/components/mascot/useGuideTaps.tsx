import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { useLanguage } from "../../lib/i18n";
import { nextGuideNote } from "./guideNotes";

export const TAP_GAP_MS = 350;
export const NOTE_MS = 4000;

function GuideNote({ note }: { note: ReturnType<typeof nextGuideNote> }) {
  const { language } = useLanguage();
  return <>{note[language]}</>;
}

export function useGuideTaps(location: string, visible: boolean) {
  const [message, setMessage] = useState<{ note: ReturnType<typeof nextGuideNote>; top: number; above: boolean; priority: number } | null>(null);
  const taps = useRef({ count: 0, timer: 0, dismiss: 0, node: null as HTMLElement | null });

  const reset = useCallback(() => {
    const run = taps.current;
    if (!run.node) return;
    window.clearTimeout(run.timer);
    window.clearTimeout(run.dismiss);
    run.count = 0;
    run.node = null;
    setMessage(null);
  }, []);

  useLayoutEffect(() => {
    if (!visible) return;
    const outside = (event: PointerEvent) => {
      if (taps.current.node && !taps.current.node.contains(event.target as Node)) reset();
    };
    window.addEventListener("pointerdown", outside, true);
    window.addEventListener("pointercancel", reset, true);
    window.addEventListener("scroll", reset, true);
    window.addEventListener("resize", reset);
    return () => {
      window.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("pointercancel", reset, true);
      window.removeEventListener("scroll", reset, true);
      window.removeEventListener("resize", reset);
      reset();
    };
  }, [visible, location, reset]);

  const tap = useCallback((node: HTMLElement, priority: number, link?: HTMLAnchorElement) => {
    const run = taps.current;
    if (run.node !== node) reset();
    run.node = node;
    window.clearTimeout(run.timer);
    run.count++;
    if (run.count % 5 === 0) {
      const bounds = node.getBoundingClientRect();
      const above = bounds.top > window.innerHeight / 2;
      setMessage({ note: nextGuideNote(), priority, above, top: above ? bounds.top - 6 : bounds.bottom + 6 });
      window.clearTimeout(run.dismiss);
      run.dismiss = window.setTimeout(() => setMessage(null), NOTE_MS);
    }
    // Only the artwork waits for a second tap. The label and assistive activation
    // go straight through the original link. A sixth tap must not open Ask.
    run.timer = window.setTimeout(() => {
      if (run.count === 1 && link?.isConnected && node.dataset.guideSelected) link.click();
      run.count = 0;
    }, TAP_GAP_MS);
  }, [reset]);

  const note = <div className="hint-guide-note" role="status" aria-atomic="true"
    style={message ? { top: message.top, zIndex: message.priority + 1, transform: message.above ? "translateY(-100%)" : undefined } : undefined}>
    {message && <GuideNote note={message.note} />}
  </div>;
  return { tap, reset, note };
}
