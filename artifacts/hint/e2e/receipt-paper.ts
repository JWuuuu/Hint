import { readFile } from "node:fs/promises";
import { appHref, expect, type Locator, type Page } from "./fixtures";
import { getTarotCardImage } from "../src/modules/tarot/logic/cardImageMap";

/**
 * Checks for the approved receipt: one vector ticket per sheet, mirrored onto
 * the paper-roll canvas, printed automatically when Share opens.
 *
 * The vector ticket stays in the page for assistive technology and layout; the
 * canvas is what a sighted reader sees. Structure is therefore read from the
 * ticket, and anything a reader must actually see is confirmed from pixels.
 */

export const RECEIPT_LANGUAGES = ["en", "zh", "es", "ja", "ko"] as const;
export type ReceiptLanguage = (typeof RECEIPT_LANGUAGES)[number];

/** Visible labels of the receipt screen, as shipped in receiptStrings.ts. */
export const receiptCopy: Record<ReceiptLanguage, { share: string; skip: string; replay: string; save: string; reveal: string }> = {
  en: { share: "Share receipt", skip: "Skip", replay: "Print again", save: "Save image", reveal: "Tap to reveal" },
  zh: { share: "分享小票", skip: "跳过", replay: "再次打印", save: "保存图片", reveal: "点击揭晓小票" },
  es: { share: "Compartir recibo", skip: "Saltar", replay: "Volver a imprimir", save: "Guardar imagen", reveal: "Toca para revelar" },
  ja: { share: "レシートを共有", skip: "スキップ", replay: "もう一度印刷", save: "画像を保存", reveal: "タップして見る" },
  ko: { share: "영수증 공유", skip: "건너뛰기", replay: "다시 인쇄", save: "이미지 저장", reveal: "탭하여 확인" },
};

/** Paper colours of the two receipt themes (dailyReceiptArtwork.ts palettes). */
const PAPER = { bright: [255, 250, 245], dark: [239, 222, 228] } as const;
/** Exports are the 650-unit ticket at 2x; a single ticket never exceeds 4096 units. */
export const RECEIPT_EXPORT_WIDTH = 1300;
const RECEIPT_EXPORT_MAX_HEIGHT = 8192;
/**
 * The Daily sheet is 131 CSS px wide on the smallest supported phone (375x667)
 * at standard text size. Narrower than about that, the reader can no longer
 * check the receipt before sharing, whatever the text size setting.
 */
export const RECEIPT_MIN_SHEET_WIDTH = 120;
/** Distinct 15-bit colours expected inside real card artwork; blank paper stays in single digits. */
const ARTWORK_MIN_COLOURS = 24;

type Region = { x: number; y: number; width: number; height: number };
/** colours: distinct 15-bit colours. mean: average RGBA. dominant: average RGB of the most common colour. */
type RegionStats = { colours: number; mean: [number, number, number, number]; dominant: [number, number, number] };

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const ticket = (dialog: Locator) => dialog.getByTestId("daily-receipt-paper");

/**
 * Records every phase each printer goes through, from the first document
 * script on. One array per mounted printer: an opening or a replay is one run.
 */
export async function recordReceiptPrintRuns(page: Page) {
  await page.addInitScript(() => {
    const runs: string[][] = [];
    const known = new WeakMap<Element, string[]>();
    const note = (printer: Element) => {
      let run = known.get(printer);
      if (!run) { run = []; known.set(printer, run); runs.push(run); }
      const phase = printer.getAttribute("data-phase") ?? "";
      if (run.at(-1) !== phase) run.push(phase);
    };
    Object.assign(window, { receiptPrintRuns: runs });
    new MutationObserver(records => {
      for (const record of records) {
        if (record.type === "attributes") { if ((record.target as Element).matches(".receipt-printer")) note(record.target as Element); continue; }
        for (const node of record.addedNodes) {
          if (!(node instanceof Element)) continue;
          if (node.matches(".receipt-printer")) note(node);
          node.querySelectorAll(".receipt-printer").forEach(note);
        }
      }
    }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-phase"] });
  });
}

export function receiptPrintRuns(page: Page): Promise<string[][]> {
  return page.evaluate(() => (window as unknown as { receiptPrintRuns: string[][] }).receiptPrintRuns.map(run => [...run]));
}

/**
 * One run prints at most once and finishes exactly once, in order, without a
 * tap: "animated" runs must feed the paper, reduced-motion runs must not.
 */
export function expectSinglePrint(run: string[], motion: "animated" | "reduced" | "skipped", label = "receipt run") {
  const order = ["idle", "warming", "printing", "complete"];
  expect(run.filter(phase => !order.includes(phase)), `${label}: only known phases`).toEqual([]);
  expect(run.map(phase => order.indexOf(phase)), `${label}: phases never repeat or go back (${run.join(" > ")})`).toEqual([...run.map(phase => order.indexOf(phase))].sort((a, b) => a - b).filter((value, index, all) => all.indexOf(value) === index));
  expect(run.filter(phase => phase === "complete"), `${label}: completes exactly once (${run.join(" > ")})`).toHaveLength(1);
  expect(run.at(-1), `${label}: ends complete`).toBe("complete");
  if (motion === "animated") expect(run.filter(phase => phase === "printing"), `${label}: paper feeds exactly once (${run.join(" > ")})`).toHaveLength(1);
  if (motion === "reduced") expect(run.filter(phase => phase === "warming" || phase === "printing"), `${label}: reduced motion never feeds`).toEqual([]);
}

/** The ticket carries exactly this card: its artwork, its name and its spoken summary. */
export async function expectReceiptCard(dialog: Locator, cardId: string, cardName?: string) {
  const art = ticket(dialog).locator("svg image.daily-receipt-card-art");
  await expect(art, "one card on a Daily receipt").toHaveCount(1);
  await expect(art).toHaveAttribute("href", appHref(getTarotCardImage(cardId, "hint-classic")!));
  if (!cardName) return;
  await expect(art.locator("title")).toHaveText(cardName);
  await expect(ticket(dialog).locator("svg")).toHaveAttribute("aria-label", new RegExp(`${escapeRegExp(cardName)}$`));
}

/** Once printed, the letter is offered to assistive technology; before that it is withheld. */
export async function expectReceiptAnnounced(dialog: Locator) {
  await expect(dialog.locator(".receipt-printer")).toHaveAttribute("data-phase", "complete");
  await expect(dialog.locator(".receipt-printer__result-content")).toHaveAttribute("aria-hidden", "false");
}

async function pixelStats(page: Page, png: Buffer, regions: Record<string, Region>) {
  return page.evaluate(async ({ base64, regions }) => {
    const bytes = Uint8Array.from(atob(base64), character => character.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width; canvas.height = bitmap.height;
    const context = canvas.getContext("2d", { willReadFrequently: true })!;
    context.drawImage(bitmap, 0, 0);
    const stats: Record<string, { colours: number; mean: [number, number, number, number]; dominant: [number, number, number] }> = {};
    for (const [name, region] of Object.entries(regions)) {
      const x = Math.max(0, Math.round(region.x)), y = Math.max(0, Math.round(region.y));
      const width = Math.max(1, Math.min(bitmap.width - x, Math.round(region.width)));
      const height = Math.max(1, Math.min(bitmap.height - y, Math.round(region.height)));
      const { data } = context.getImageData(x, y, width, height);
      const colours = new Map<number, [number, number, number, number]>(), sum = [0, 0, 0, 0];
      for (let index = 0; index < data.length; index += 4) {
        const key = (data[index] >> 3) << 10 | (data[index + 1] >> 3) << 5 | data[index + 2] >> 3;
        const bin = colours.get(key) ?? colours.set(key, [0, 0, 0, 0]).get(key)!;
        bin[3]++;
        for (let channel = 0; channel < 3; channel++) bin[channel] += data[index + channel];
        for (let channel = 0; channel < 4; channel++) sum[channel] += data[index + channel];
      }
      const most = [...colours.values()].sort((a, b) => b[3] - a[3])[0];
      stats[name] = { colours: colours.size, mean: sum.map(value => Math.round(value / (data.length / 4))) as [number, number, number, number],
        dominant: [0, 1, 2].map(channel => Math.round(most[channel] / most[3])) as [number, number, number] };
    }
    return { width: bitmap.width, height: bitmap.height, stats };
  }, { base64: png.toString("base64"), regions }) as Promise<{ width: number; height: number; stats: Record<string, RegionStats> }>;
}

/**
 * What a sighted reader gets: a sheet large enough to check, inside the screen
 * width, really showing card artwork where the ticket places it, on paper of
 * the selected theme. Read from a screenshot, so it holds for the canvas roll
 * and for the vector fallback.
 */
export async function expectPrintedSheetShowsCard(page: Page, dialog: Locator, theme: "bright" | "dark") {
  await expectReceiptAnnounced(dialog);
  const scroll = dialog.locator(".receipt-share-scroll");
  await expect.poll(() => ticket(dialog).locator("svg").evaluate(svg => Math.round(svg.getBoundingClientRect().width)),
    { message: "the printed sheet stays large enough to check before sharing" }).toBeGreaterThanOrEqual(RECEIPT_MIN_SHEET_WIDTH);
  await expect.poll(async () => {
    await scroll.evaluate(async element => {
      element.querySelector(".daily-receipt-card-art")!.scrollIntoView({ block: "center" });
      await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame);
    });
    const geometry = await scroll.evaluate(element => {
      const view = element.getBoundingClientRect();
      const art = element.querySelector(".daily-receipt-card-art")!.getBoundingClientRect();
      const sheet = element.querySelector(".daily-receipt-paper svg")!.getBoundingClientRect();
      // Stay inside the parts of the sheet and artwork that are on screen at this scroll position.
      const visible = (rect: DOMRect) => { const top = Math.max(rect.top, view.top), bottom = Math.min(rect.bottom, view.bottom); return { x: rect.left - view.left, y: top - view.top, width: rect.width, height: bottom - top }; };
      return { viewWidth: view.width, art: visible(art), sheet: visible(sheet), sheetFitsWidth: sheet.left >= view.left - 1 && sheet.right <= view.right + 1 };
    });
    const shot = await scroll.screenshot();
    const inset = (region: Region, by: number): Region => ({ x: region.x + region.width * by, y: region.y + region.height * by, width: region.width * (1 - by * 2), height: region.height * (1 - by * 2) });
    const probe = await pixelStats(page, shot, { whole: { x: 0, y: 0, width: 1, height: 1 } });
    const scale = probe.width / geometry.viewWidth;
    const scaled = (region: Region): Region => ({ x: region.x * scale, y: region.y * scale, width: region.width * scale, height: region.height * scale });
    const { stats } = await pixelStats(page, shot, { artwork: scaled(inset(geometry.art, .2)), sheet: scaled(inset(geometry.sheet, .08)) });
    const paper = PAPER[theme];
    return {
      visibleArtwork: geometry.art.height,
      sheetFitsWidth: geometry.sheetFitsWidth,
      artworkPainted: stats.artwork.colours >= ARTWORK_MIN_COLOURS,
      // Paper is the most common colour of the sheet at any print size. Roll
      // lighting shades it slightly; the theme's paper stays recognisable.
      themedPaper: stats.sheet.dominant.every((value, channel) => Math.abs(value - paper[channel]) <= 16),
      paper: stats.sheet.dominant.join(","),
    };
  }, { message: "the visible sheet shows card artwork on themed paper" }).toMatchObject({ sheetFitsWidth: true, artworkPainted: true, themedPaper: true });
}

/**
 * The last printed line of the letter can be scrolled fully into view above the
 * action bar and is not covered by any control.
 */
export async function expectReceiptEndReachable(dialog: Locator) {
  const scroll = dialog.locator(".receipt-share-scroll");
  await scroll.evaluate(element => { element.scrollTop = element.scrollHeight; });
  await expect.poll(() => dialog.evaluate(root => {
    const view = root.querySelector(".receipt-share-scroll")!;
    const line = root.querySelector("[data-receipt-footer] text");
    if (!line) return { printedLine: false };
    const bounds = view.getBoundingClientRect(), text = line.getBoundingClientRect();
    const actions = root.querySelector(".receipt-share-footer")!.getBoundingClientRect();
    const hit = document.elementFromPoint(text.left + text.width / 2, text.top + text.height / 2);
    return {
      printedLine: text.width > 0 && text.height > 0,
      insideScrollArea: text.top >= bounds.top - 1 && text.bottom <= bounds.bottom + 1 && text.left >= bounds.left - 1 && text.right <= bounds.right + 1,
      aboveActions: text.bottom <= actions.top + 1,
      uncovered: Boolean(hit && view.contains(hit)),
    };
  }), { message: "the closing line of the receipt is reachable" }).toEqual({ printedLine: true, insideScrollArea: true, aboveActions: true, uncovered: true });
}

/** Every action is a full-size touch target, on screen, and receives its own tap. */
export async function expectReceiptActionsReachable(dialog: Locator, safeBottom = 0) {
  const actions = dialog.locator(".receipt-share-footer button");
  await expect(actions).toHaveCount(3);
  const bounds = await actions.evaluateAll(buttons => buttons.map(button => {
    const rect = button.getBoundingClientRect();
    return { name: button.textContent, width: rect.width, height: rect.height, left: rect.left, rightSpace: window.innerWidth - rect.right, bottomSpace: window.innerHeight - rect.bottom,
      reachable: button.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)) };
  }));
  for (const bound of bounds) {
    expect(bound.height, `${bound.name}: 44px tall`).toBeGreaterThanOrEqual(44);
    expect(bound.width, `${bound.name}: 44px wide`).toBeGreaterThanOrEqual(44);
    expect(bound.left, `${bound.name}: inside the left edge`).toBeGreaterThanOrEqual(0);
    expect(bound.rightSpace, `${bound.name}: inside the right edge`).toBeGreaterThanOrEqual(0);
    expect(bound.bottomSpace, `${bound.name}: above the home indicator`).toBeGreaterThanOrEqual(safeBottom);
    expect(bound.reachable, `${bound.name}: receives its own tap`).toBe(true);
  }
}

/**
 * The saved/shared file is a real PNG of this receipt: full export width,
 * portrait, card artwork where the ticket places it, on the theme's paper.
 */
export async function expectExportedReceipt(page: Page, dialog: Locator, path: string, theme: "bright" | "dark") {
  const bytes = await readFile(path);
  expect(bytes.subarray(0, 8), "PNG signature").toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const width = bytes.readUInt32BE(16), height = bytes.readUInt32BE(20);
  expect(width, "export width").toBe(RECEIPT_EXPORT_WIDTH);
  expect(height, "a portrait ticket").toBeGreaterThan(width);
  expect(height, "a single ticket").toBeLessThanOrEqual(RECEIPT_EXPORT_MAX_HEIGHT);
  expect(bytes.byteLength, "more than an empty sheet").toBeGreaterThan(50_000);
  // The export lays the card out exactly as the on-screen ticket does, at 2x.
  const placement = await ticket(dialog).locator("svg").evaluate(svg => {
    const art = svg.querySelector("image.daily-receipt-card-art")!;
    const offset = Number(/translate\(\s*[-\d.]+[\s,]+([-\d.]+)/.exec(art.parentElement?.getAttribute("transform") ?? "")?.[1] ?? 0);
    const number = (name: string) => Number(art.getAttribute(name));
    return { x: number("x"), y: number("y") + offset, width: number("width"), height: number("height"), units: Number(svg.getAttribute("width")) };
  });
  const scale = width / placement.units;
  const artwork = { x: (placement.x + placement.width * .2) * scale, y: (placement.y + placement.height * .2) * scale, width: placement.width * .6 * scale, height: placement.height * .6 * scale };
  const gutter = { x: (placement.x + placement.width * 1.03) * scale, y: artwork.y, width: placement.width * .06 * scale, height: artwork.height };
  const decoded = await pixelStats(page, bytes, { artwork, gutter });
  expect({ width: decoded.width, height: decoded.height }, "the file decodes at its declared size").toEqual({ width, height });
  expect(decoded.stats.artwork.colours, "card artwork is in the exported image").toBeGreaterThanOrEqual(ARTWORK_MIN_COLOURS);
  expect(decoded.stats.gutter.mean[3], "paper is opaque").toBe(255);
  PAPER[theme].forEach((value, channel) => expect(Math.abs(decoded.stats.gutter.mean[channel] - value), `exported paper uses the ${theme} sheet`).toBeLessThanOrEqual(4));
  return { width, height, bytes: bytes.byteLength };
}
