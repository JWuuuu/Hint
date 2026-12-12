import { usesGeneralCardMeanings, type LocalTarotReading } from "../../readings/localTarotReadings";
import { getTarotCardImage, readingCardFace } from "./cardImageMap";
import { getTarotReceiptInsight } from "./receiptPrivacy";
import { getReceiptCardCaption } from "./receiptCardCaptions";
import { hintDownloadUrl, validatePublicUrl } from "@/lib/publicUrls";
import { translateText } from "../../../lib/LocalizedText";
import type { HintLanguage } from "../../../lib/i18n";
import { receiptCardName, receiptPosition, receiptSpreadLabel, receiptOriginalTextLabel } from "./receiptCopy";
import { createReceiptPng } from "./receiptPng";
import { embeddedCardPicture } from "../../receipt-printer/receiptCardPicture";
import { inReceiptWorkLine } from "../../receipt-printer/receiptWorkLine";
import { buildDailyReceiptArtwork, type ReceiptMeasure } from "../../receipt-printer/dailyReceiptArtwork";
import { buildTarotReceiptArtwork } from "../../receipt-printer/tarotReceiptArtwork";
import { DEMO_RELIABILITY_COPY } from "../../../lib/demoReliabilityCopy";
import { receiptText } from "../../receipt-printer/receiptStrings";
import type { DailyScoreKey } from "../../home/types/home.types";
import { isNativeShell } from "../../../lib/mobile/runtime";

export { getTarotReceiptCardLayout } from "./receiptLayout";

export type TarotReceiptModel = {
  theme?: "bright" | "dark";
  kind?: "daily";
  spreadType?: string;
  language?: HintLanguage;
  title: string;
  notice?: string;
  date: string;
  insight: string;
  question?: string;
  personal?: boolean;
  cards: Array<{
    name: string;
    position: string;
    orientation: "upright" | "reversed";
    image?: string;
    meaning?: string;
  }>;
  downloadUrl?: string;
  details?: Array<{ label: string; value: string }>;
  daily?: {
    scores: Array<{ key: DailyScoreKey; label: string; score: number }>;
    lucky: Array<{ key: "color" | "number"; label: string; value: string; swatch?: string }>;
  };
  labels: { brand: string; reading: string; footer: string; originalText?: string };
};

export function getHintDownloadUrl() {
  try { return validatePublicUrl(hintDownloadUrl()).href; }
  catch { return undefined; }
}

export function buildTarotReceiptModel(
  reading: Pick<LocalTarotReading, "spreadType" | "createdAt" | "interpretationStatus" | "shortAnswer" | "question" | "cardArtId" | "roomDesign"> & {
    cards: Pick<LocalTarotReading["cards"][number], "cardId" | "orientation">[];
  },
  includeQuestion: boolean,
  downloadUrl = getHintDownloadUrl(),
  language: HintLanguage = "en",
): TarotReceiptModel {
  return {
    language,
    spreadType: reading.spreadType,
    notice: usesGeneralCardMeanings(reading.interpretationStatus)
      ? DEMO_RELIABILITY_COPY[language]["tarot.flow.chat.fallback"] : undefined,
    title: receiptSpreadLabel(reading.spreadType, language),
    date: new Date(reading.createdAt).toLocaleDateString(language, {
      month: "long",
      day: "numeric",
      year: "numeric",
    }),
    personal: includeQuestion,
    insight: getTarotReceiptInsight(reading.cards, reading.shortAnswer, includeQuestion),
    question: includeQuestion ? reading.question?.trim() || undefined : undefined,
    cards: reading.cards.map((card, index) => ({
      name: receiptCardName(card.cardId, index, language),
      position: receiptPosition(reading.spreadType, index, language),
      orientation: card.orientation,
      // A compact canonical reflection under each card, without archived private copy.
      meaning: getReceiptCardCaption(card.cardId, card.orientation),
      image: getTarotCardImage(
        card.cardId,
        readingCardFace(reading),
      ) ?? undefined,
    })),
    downloadUrl,
    labels: {
      brand: translateText("HINT TAROT", language), reading: translateText("YOUR READING", language),
      footer: receiptText(language, "tarotFooter"),
      originalText: receiptOriginalTextLabel(includeQuestion && Boolean(reading.shortAnswer.trim()), language),
    },
  };
}

type ReceiptOperationOptions = { signal?: AbortSignal; language?: HintLanguage; url?: string; imageTitle?: string };

function requireActive(signal?: AbortSignal) {
  if (signal?.aborted) throw new DOMException("Receipt cancelled", "AbortError");
}

function loadImage(src: string, signal?: AbortSignal, timeoutMs = 2_500) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    requireActive(signal);
    const image = new Image();
    let settled = false;
    const cancel = () => finish("abort");
    const finish = (result: "load" | "error" | "abort") => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      image.onload = null;
      image.onerror = null;
      signal?.removeEventListener("abort", cancel);
      if (result === "load") resolve(image);
      else if (result === "abort") {
        image.src = "";
        reject(new DOMException("Receipt cancelled", "AbortError"));
      }
      else reject(new Error(`Receipt image did not load: ${src}`));
    };
    const timer = window.setTimeout(() => finish("error"), timeoutMs);
    image.onload = () => finish("load");
    image.onerror = () => finish("error");
    signal?.addEventListener("abort", cancel, { once: true });
    image.crossOrigin = "anonymous";
    image.src = src;
  });
}

/** Keep the printed reading intact and add the common download footer to exports. */
export async function createTarotReceiptBlob(model: TarotReceiptModel, { signal }: ReceiptOperationOptions = {}) {
  requireActive(signal);
  const embeddedImages = await Promise.all(model.cards.map(async card => {
    if (!card.image) throw new Error("Receipt artwork unavailable");
    // Shared with the paper on screen, which shows the same picture.
    const picture = await embeddedCardPicture(card.image, signal);
    requireActive(signal);
    return picture;
  }));
  requireActive(signal);
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas unavailable");
  const measure: ReceiptMeasure = (text, size, weight) => {
    context.font = `${weight} ${size}px Georgia, "Times New Roman", serif`;
    return context.measureText(text).width;
  };
  const artwork = model.kind === "daily"
    ? buildDailyReceiptArtwork(model, measure, embeddedImages[0], false, { downloadFooter: true })
    : buildTarotReceiptArtwork(model, measure, embeddedImages, false, { downloadFooter: true });
  const svgUrl = URL.createObjectURL(new Blob([artwork.svg], { type: "image/svg+xml;charset=utf-8" }));
  try {
    // Decoding the sheet and encoding the image each hold the page still; they take their turn with
    // the paper on screen, which is being prepared at the same time.
    const sheet = await inReceiptWorkLine(() => loadImage(svgUrl, signal), signal);
    requireActive(signal);
    return await inReceiptWorkLine(() => {
      canvas.width = artwork.width * 2;
      canvas.height = artwork.height * 2;
      context.scale(2, 2);
      context.drawImage(sheet, 0, 0, artwork.width, artwork.height);
      return createReceiptPng(canvas, signal);
    }, signal);
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}

function blobToBase64(blob: Blob, signal?: AbortSignal) {
  return new Promise<string>((resolve, reject) => {
    requireActive(signal);
    const reader = new FileReader();
    const cancel = () => {
      finish(new DOMException("Receipt cancelled", "AbortError"));
      reader.abort();
    };
    const timer = setTimeout(() => {
      finish(new Error("Receipt conversion timed out"));
      reader.abort();
    }, 10_000);
    function finish(error?: unknown) {
      clearTimeout(timer);
      signal?.removeEventListener("abort", cancel);
      reader.onload = reader.onerror = reader.onabort = null;
      if (error) { reject(error); return; }
      const data = String(reader.result).split(",", 2)[1];
      if (data) resolve(data);
      else reject(new Error("Receipt image unavailable"));
    }
    signal?.addEventListener("abort", cancel, { once: true });
    reader.onerror = reader.onabort = () => finish(reader.error ?? new Error("Receipt read failed"));
    reader.onload = () => finish();
    try { reader.readAsDataURL(blob); }
    catch (error) { finish(error); }
  });
}

export type TarotReceiptShareOutcome = "shared" | "saved" | "cancelled";

function downloadReceipt(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  try { link.click(); }
  finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
}

/** Save the prepared image locally; this action never opens the share sheet. */
export async function saveTarotReceipt(blob: Blob, fileName: string, { signal }: ReceiptOperationOptions = {}): Promise<"photos" | "downloaded"> {
  requireActive(signal);
  if (!isNativeShell()) {
    downloadReceipt(blob, fileName);
    return "downloaded";
  }
  const { photoLibrary } = await import("../../../lib/mobile/photoLibrary");
  requireActive(signal);
  const { granted } = await photoLibrary.requestSavePermission();
  requireActive(signal);
  if (!granted) throw Object.assign(new Error("Photo permission denied"), { code: "PHOTO_PERMISSION_DENIED" });
  const base64 = await blobToBase64(blob, signal);
  requireActive(signal);
  await photoLibrary.saveImage({ base64, fileName });
  requireActive(signal);
  return "photos";
}

export function isTarotShareCancellation(error: unknown) {
  if (error instanceof DOMException && error.name === "AbortError") return true;
  // The iOS bridge can return a plain rejection object or an Error.
  const message = typeof error === "object" && error !== null && "message" in error
    ? error.message : error;
  if (typeof message !== "string") return false;
  const normalizedMessage = message.trim().toLowerCase();
  return normalizedMessage === "share canceled" || normalizedMessage === "share cancelled";
}

export async function shareTarotReceipt(
  blob: Blob,
  fileName: string,
  { signal, language = "en", url, imageTitle }: ReceiptOperationOptions = {},
): Promise<TarotReceiptShareOutcome> {
  requireActive(signal);
  const capacitor = (window as Window & {
    Capacitor?: { isNativePlatform?: () => boolean };
  }).Capacitor;
  if (capacitor?.isNativePlatform?.()) {
    const [{ Filesystem, Directory }, { Share }] = await Promise.all([
      import("@capacitor/filesystem"),
      import("@capacitor/share"),
    ]);
    requireActive(signal);
    const data = await blobToBase64(blob, signal);
    requireActive(signal);
    const cacheFileName = `${crypto.randomUUID()}-${fileName}`;
    try {
      await Filesystem.writeFile({
        path: cacheFileName,
        data,
        directory: Directory.Cache,
      });
      requireActive(signal);
      const uri = await Filesystem.getUri({
        path: cacheFileName,
        directory: Directory.Cache,
      });
      requireActive(signal);
      try {
        await Share.share({
          title: imageTitle ?? translateText("My letter from Hint", language),
          ...(imageTitle ? {} : { text: translateText("A letter from Hint", language) }),
          ...(url ? { url } : {}),
          files: [uri.uri],
          dialogTitle: imageTitle ?? translateText("Share your letter", language),
        });
      } catch (error) {
        if (isTarotShareCancellation(error)) return "cancelled" as const;
        throw error;
      }
    } finally {
      await Filesystem.deleteFile({
        path: cacheFileName,
        directory: Directory.Cache,
      }).catch(() => undefined);
    }
    return "shared" as const;
  }

  const file = new File([blob], fileName, { type: "image/png" });
  const webNavigator = navigator as unknown as {
    share?: (data: ShareData) => Promise<void>;
    canShare?: (data?: ShareData) => boolean;
  };
  let canShareFile = false;
  try {
    canShareFile = Boolean(
      typeof webNavigator.share === "function" &&
        typeof webNavigator.canShare === "function" &&
        webNavigator.canShare({ files: [file] }),
    );
  } catch {
    canShareFile = false;
  }
  if (canShareFile && webNavigator.share) {
    try {
      await webNavigator.share({ title: translateText("My letter from Hint", language), files: [file] });
    } catch (error) {
      if (isTarotShareCancellation(error)) return "cancelled" as const;
      throw error;
    }
    return "shared" as const;
  }

  downloadReceipt(blob, fileName);
  return "saved" as const;
}
