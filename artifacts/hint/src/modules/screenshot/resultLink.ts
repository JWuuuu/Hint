import { validatePublicUrl } from "../../lib/publicUrls";
import { RITUAL_TAROT_DECK, type CardOrientation } from "../tarot/logic/createHiddenDeck";
import { getNamedSpreadLayout } from "../tarot/logic/spreadPreviewLayout";
import type { ReceiptSource } from "../receipt-printer/ReceiptShareDialog";

export type SharedResult = {
  spread: string;
  date: string;
  cards: { cardId: string; orientation: CardOrientation }[];
};

const ids = new Set(RITUAL_TAROT_DECK.map(card => card.cardId));
const prefix = "#cards=v1.";

export function downloadAddress() {
  const base = import.meta.env.VITE_HINT_PUBLIC_URL?.trim().replace(/\/$/, "");
  if (!base) return null;
  try {
    const url = validatePublicUrl(import.meta.env.VITE_HINT_DOWNLOAD_URL || base + "/download");
    if (url.origin === validatePublicUrl(base).origin && url.pathname.endsWith("/download")) return url.href;
  } catch { /* No shareable address in an unconfigured build. */ }
  return null;
}

// The fragment stays out of the download request. Accept only canonical card
// identities and positions, never a reading ID, profile, question or free text.
export function parseResultLink(url: string): SharedResult | null {
  const download = downloadAddress();
  if (!download || !url.startsWith(download + prefix) || url.length > 512) return null;
  const [date, spread, ...codes] = url.slice(download.length + prefix.length).split(".");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const day = new Date(date + "T12:00:00Z");
  if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== date) return null;
  if (codes.length < 1 || codes.length > 9) return null;
  if (spread === "daily") {
    if (codes.length !== 1 || codes[0].startsWith("~")) return null;
  } else if (spread !== "tarot" && getNamedSpreadLayout(spread)?.length !== codes.length) return null;
  const cards: SharedResult["cards"] = [];
  for (const code of codes) {
    const reversed = code.startsWith("~");
    const cardId = reversed ? code.slice(1) : code;
    if (!ids.has(cardId) || cards.some(card => card.cardId === cardId)) return null;
    cards.push({ cardId, orientation: reversed ? "reversed" : "upright" });
  }
  return { date, spread, cards };
}

export function sharedResultLink({ date, spread, cards }: SharedResult) {
  const download = downloadAddress();
  if (!download || !/^\d{4}-\d{2}-\d{2}$/.test(date) || cards.some(card => !ids.has(card.cardId))) return download;
  const codes = cards.map(card => (card.orientation === "reversed" ? "~" : "") + card.cardId);
  const url = download + prefix + [date, spread, ...codes].join(".");
  return parseResultLink(url) ? url : download;
}

export function resultLink(source: ReceiptSource | null) {
  if (!source) return downloadAddress();
  if (source.kind === "daily") {
    const { date, card } = source.report;
    return sharedResultLink({ date, spread: "daily", cards: [{ cardId: card.cardId, orientation: "upright" }] });
  }
  const { spreadType, createdAt, cards } = source.reading;
  const day = new Date(createdAt);
  if (!Number.isFinite(day.getTime())) return downloadAddress();
  const date = [day.getFullYear(), String(day.getMonth() + 1).padStart(2, "0"), String(day.getDate()).padStart(2, "0")].join("-");
  const spread = getNamedSpreadLayout(spreadType)?.length === cards.length ? spreadType : "tarot";
  return sharedResultLink({ date, spread, cards });
}

// Cold launches can arrive before the app mounts. Keep the public result in
// memory and out of navigation history, analytics and the recipient's readings.
let received: SharedResult | null = null;
const listeners = new Set<() => void>();
export function receiveResult(result: SharedResult | null) {
  received = result;
  listeners.forEach(listener => listener());
}
export function currentResult() { return received; }
export function subscribeResult(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
