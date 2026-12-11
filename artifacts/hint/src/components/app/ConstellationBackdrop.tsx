import { useEffect, useMemo, useRef } from "react";
import { useMotionPolicy } from "@/lib/motionPolicy";
import { createConstellationRenderer, paintConstellationBackground, textClearance, type TextBox } from "./constellationBackground";
import "./constellation-backdrop.css";

const CONSTELLATION_SETTINGS = { strength: .65, motion: .55, glow: .95 };
/** A page that draws a sky of its own (Profile's sign) marks it; the shared sky steps back to this share there. */
const OWN_SKY = "[data-own-sky]";
const STEPPED_BACK = { strength: .3, glow: .4 };
/** Catch layout shifts that do not emit a scroll or change the document. */
const REMEASURE_MS = 400;
const IGNORED = ".hint-app-background, script, style, noscript, svg";

/** Things that are not text but should not have a star shining through them either. */
const CONTROLS = "button, a[href], [role='button'], select, textarea, input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=range]), svg";

/**
 * Every line of text over the sky, and every button, link, field and icon, in the canvas's own px, so the
 * shining stars keep off them. A field counts as a whole box: what is typed there is not a text node.
 */
export function readTextBoxes(scope: HTMLElement, canvas: HTMLCanvasElement): TextBox[] {
  const origin = canvas.getBoundingClientRect();
  if (!origin.width || !origin.height) return [];
  // The device preview scales the whole phone; the canvas draws in its unscaled size.
  const sx = canvas.clientWidth / origin.width, sy = canvas.clientHeight / origin.height;
  const boxes: TextBox[] = [];
  const add = (rect: DOMRect) => {
    if (rect.width < 1 || rect.height < 1 || rect.bottom < origin.top || rect.top > origin.bottom
      || rect.right < origin.left || rect.left > origin.right) return;
    boxes.push({ left: (rect.left - origin.left) * sx, top: (rect.top - origin.top) * sy,
      right: (rect.right - origin.left) * sx, bottom: (rect.bottom - origin.top) * sy });
  };
  const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT, {
    acceptNode: node => /\S/.test(node.nodeValue ?? "") && !node.parentElement?.closest(IGNORED)
      ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT,
  });
  const range = document.createRange();
  for (let node = walker.nextNode(); node && boxes.length < 1500; node = walker.nextNode()) {
    range.selectNodeContents(node);
    for (const rect of range.getClientRects()) add(rect);
  }
  // A control as big as a third of the screen is a wrapper, not something to read; its words are already in.
  const wrapper = origin.width * origin.height / 3;
  scope.querySelectorAll<Element>(CONTROLS).forEach(control => {
    if (control.closest(".hint-app-background")) return;
    const rect = control.getBoundingClientRect();
    if (rect.width * rect.height <= wrapper) add(rect);
  });
  return boxes;
}

export function ConstellationBackdrop({ paused = false }: { paused?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const elapsedRef = useRef(0);
  const renderer = useMemo(createConstellationRenderer, []);
  const { reduced, pageVisible } = useMotionPolicy();

  useEffect(() => {
    // Coming back into view restarts this effect with a fresh measurement.
    if (!pageVisible) return;
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    const themeRoot = canvas.closest<HTMLElement>("[data-hint-theme]") ?? document.documentElement;
    const animating = !reduced && !paused;
    let frame = 0;
    let staticFrame = 0;
    let lastTime = 0;
    let lastPaint = 0;
    let boxes: TextBox[] = [];
    let measuredAt = -Infinity;
    let wordsMoved = true;
    const clearance = (x: number, y: number, reach: number) => textClearance(boxes, x, y, reach);
    let quiet = 0;
    let quietTarget = 0;
    const measure = (now: number) => {
      boxes = readTextBoxes(themeRoot, canvas);
      quietTarget = themeRoot.querySelector(OWN_SKY) ? 1 : 0;
      measuredAt = now;
      wordsMoved = false;
    };

    const draw = () => {
      // Use layout dimensions so the device preview's scale does not alter the artwork.
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (!width || !height) return;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const pixelWidth = Math.round(width * ratio);
      const pixelHeight = Math.round(height * ratio);
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
      }
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      const backgroundTheme = themeRoot.dataset.hintTheme === "dark" ? "dark" : "bright";
      paintConstellationBackground(context, width, height, backgroundTheme);
      // Stepping back and returning take about a second while the sky moves; a still sky changes at once.
      quiet = animating ? quiet + (quietTarget - quiet) * .06 : quietTarget;
      const mix = (full: number, back: number) => full * (1 + (back - 1) * quiet);
      renderer.draw(context, width, height, elapsedRef.current, { ...CONSTELLATION_SETTINGS, theme: backgroundTheme, clearance,
        strength: mix(CONSTELLATION_SETTINGS.strength, STEPPED_BACK.strength), glow: mix(CONSTELLATION_SETTINGS.glow, STEPPED_BACK.glow) });
      if (canvas.dataset.backgroundTheme !== backgroundTheme) canvas.dataset.backgroundTheme = backgroundTheme;
    };
    // A still sky (reduced motion or paused) is drawn again when the words move.
    const drawStill = () => {
      if (staticFrame) return;
      staticFrame = window.requestAnimationFrame(() => {
        staticFrame = 0;
        measure(performance.now());
        draw();
      });
    };
    const wordsChanged = () => {
      wordsMoved = true;
      if (!animating) drawStill();
    };

    const animate = (now: number) => {
      if (lastTime) elapsedRef.current += Math.min((now - lastTime) / 1000, .1);
      lastTime = now;
      if (!lastPaint || now - lastPaint >= 1000 / 30) {
        lastPaint = now;
        // Coalesce scroll events, but never paint a new glint using pre-scroll positions.
        if (wordsMoved || now - measuredAt >= REMEASURE_MS) measure(now);
        draw();
      }
      frame = window.requestAnimationFrame(animate);
    };

    const resize = new ResizeObserver(() => { measure(performance.now()); draw(); });
    resize.observe(canvas);
    const pageChange = new MutationObserver(wordsChanged);
    pageChange.observe(themeRoot, {
      childList: true, subtree: true, characterData: true,
      attributeFilter: ["class", "hidden", "open", "data-own-sky", "data-hint-theme"],
    });
    // Text can reflow without a DOM mutation or a change in canvas size.
    document.fonts?.addEventListener?.("loadingdone", wordsChanged);
    document.fonts?.addEventListener?.("loadingerror", wordsChanged);
    themeRoot.addEventListener("load", wordsChanged, true);
    document.addEventListener("scroll", wordsChanged, { capture: true, passive: true });
    measure(performance.now());
    draw();
    if (animating) frame = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(frame);
      window.cancelAnimationFrame(staticFrame);
      resize.disconnect();
      pageChange.disconnect();
      document.fonts?.removeEventListener?.("loadingdone", wordsChanged);
      document.fonts?.removeEventListener?.("loadingerror", wordsChanged);
      themeRoot.removeEventListener("load", wordsChanged, true);
      document.removeEventListener("scroll", wordsChanged, { capture: true });
    };
  }, [renderer, reduced, pageVisible, paused]);

  return (
    <div className="hint-app-background" aria-hidden>
      <canvas ref={canvasRef} data-motion={reduced || !pageVisible || paused ? "paused" : "playing"} />
    </div>
  );
}
