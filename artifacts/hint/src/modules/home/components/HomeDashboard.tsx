import { DailyReminderSheet } from "../../../components/app/DailyReminder";
import { claimReminderOffer } from "../../../lib/mobile/dailyReminder";
import { recordBetaEvent } from "../../../lib/betaReport";
import { getDeviceSessionFailure, subscribeDeviceSession } from "../../../lib/deviceSession";
import { DEVICE_CONNECTION_COPY } from "../../../components/app/deviceConnectionCopy";
import { LastDailyLetter } from "./LastDailyLetter";
import { NextLetterTime } from "./NextLetterTime";
import { DailyReceiptButton } from "../../receipt-printer/DailyReceiptButton";
import { LocalizedText, translateText } from "../../../lib/LocalizedText";
import { useDailyTarotDay } from "../../../lib/useDailyTarotDay";
import { withDailyCardIdentity } from "../data/dailyCardSync";
import { watchDailyCard } from "../../../lib/dailyRestore";
import { getCachedDailyReceipt, subscribeToDailyReceiptFallbacks } from "../../../lib/dailyReceipts";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { motion } from "../../../lib/quietMotion";
import { useMotionPolicy } from "../../../lib/motionPolicy";
import { roomClosed } from "../../../lib/releaseFeatures";
import { Dialog, DialogPortal, DialogSurface, DialogTitle } from "../../../components/ui/dialog";
import { getCardCollectionSummary, saveLocalCollectionUnlock, subscribeToLocalCollectionUnlocks } from "../../../shared/tarot/cardCollection";
import "./home-dashboard.css";
import { Link } from "wouter";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Bookmark,
  BriefcaseBusiness,
  Check,
  Coins,
  Heart,
  Library,
  Moon,
  Sparkles,
  UsersRound,
  ChevronDown,
  type LucideIcon,
} from "lucide-react";
import { getAnonId, getLocalDateString } from "../../../lib/identity";
import {
  getOrCreateDailyReceipt,
  getSavedOpenedDailyReceipt,
  openDailyReceipt,
  parseServerDailyKey,
  type DailyReceipt,
} from "../../../lib/dailyReceipts";
import { getDailyReport } from "../data/dailyReport";
import { CardSigil } from "../../hold/components/CardSigil";
import { getDefaultTarotCardBackForStyle, getTarotCardBackImage } from "../../tarot/logic/cardBacks";
import { getTarotCardImage } from "../../tarot/logic/cardImageMap";
import { useLanguage } from "../../../lib/i18n";
import {
  generateSkyCardReading,
  type SkyCardReading,
} from "../../../lib/readings/generateSkyCardReading";
import type { SkySignal } from "../../../lib/tarot/skyGuidedTarot";
import { skySignalLabel } from "../../../lib/tarot/skySignalCopy";
import { THEME_LABELS } from "../../../lib/tarot/tarotThemeMap";
import {
  listLocalDailyReadingMemory,
  saveLocalDailyReading,
  subscribeToLocalDailyReadings,
} from "../../readings/localDailyReadings";
import { useProfile } from "../../../lib/useProfile";
import { readBirthProfile } from "../../../lib/astro/userBirthProfile";
import { triggerFeedback, type FeedbackIntent } from "../../../lib/feedback";
import { addNativeAppStateListener } from "../../../lib/mobile/appLifecycle";
import type { DailyReport, DailyScore } from "../types/home.types";
import { SafeImage } from "../../../shared/ui/SafeImage";
import { HintGuideSlot, useHintGuideGesture } from "../../../components/mascot/HintGuide";
import { useDailyReveal } from "../../../components/mascot/useDailyReveal";
import { useDailyDelivery } from "../../../components/mascot/useDailyDelivery";
import { dailyGuideContext } from "../../../components/mascot/hintGuideContext";
import { HomeCheckIn } from "./HomeCheckIn";
import { DailyCheckInReward } from "./DailyCheckInReward";
import { claimHomeCheckIn } from "../data/homeCheckIn";

const SKY_DECK_CARD_BACK_IMAGE = getTarotCardBackImage(getDefaultTarotCardBackForStyle("nocturne"));
const DAILY_SIGNAL_INTRO_COMPLETIONS_KEY = "hint_home_daily_signal_intro_completions_v1";
const REFERENCE_REVEAL_DUST = [
  { left: "6%", top: "24%", size: 3, delay: 0.1, glow: 0.62 },
  { left: "14%", top: "66%", size: 2, delay: 0.8, glow: 0.52 },
  { left: "23%", top: "78%", size: 2.5, delay: 1.3, glow: 0.58 },
  { left: "88%", top: "20%", size: 2.4, delay: 0.35, glow: 0.64 },
  { left: "96%", top: "35%", size: 2, delay: 1.1, glow: 0.48 },
  { left: "91%", top: "62%", size: 3.2, delay: 0.65, glow: 0.72 },
  { left: "83%", top: "76%", size: 2, delay: 1.55, glow: 0.50 },
  { left: "3%", top: "82%", size: 2.2, delay: 1.9, glow: 0.54 },
] as const;

type DailySignalIntroCompletions = Record<string, string>;

// A later flip is new bridge work, so remember interruptions of its original
// request as well. A quick hide/resume must not turn it into a fresh gesture.
function useTodayFeedbackScope() {
  const { pageVisible } = useMotionPolicy();
  const visible = useRef(pageVisible);
  visible.current = pageVisible;
  const scope = useRef({ epoch: 0, mounted: true, nativeActive: true, pageHidden: false });
  useEffect(() => {
    const current = scope.current;
    current.mounted = true;
    const visibility = () => { if (document.visibilityState === "hidden") current.epoch++; };
    const hide = () => { current.pageHidden = true; current.epoch++; };
    const show = () => { current.pageHidden = false; };
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", show);
    let disposed = false;
    let remove: (() => Promise<void>) | undefined;
    void addNativeAppStateListener(active => {
      if (disposed) return;
      current.nativeActive = active;
      if (!active) current.epoch++;
    }, { emitCurrentState: true }).then(listener => {
      if (!disposed) remove = listener;
      else void listener();
    }).catch(() => { /* Browser visibility still invalidates interrupted work. */ });
    return () => {
      disposed = true;
      current.mounted = false; current.epoch++;
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", show);
      void remove?.();
    };
  }, []);
  return {
    capture: () => scope.current.epoch,
    deliver(intent: FeedbackIntent, epoch: number) {
      const current = scope.current;
      if (current.mounted && current.epoch === epoch && current.nativeActive && !current.pageHidden &&
          visible.current && document.visibilityState !== "hidden") triggerFeedback(intent);
    },
  };
}

function dailySignalIntroCompletionKey(anonId: string, dailyKey: string) {
  return `${anonId}:${dailyKey}`;
}

function readDailySignalIntroCompletions(): DailySignalIntroCompletions {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(DAILY_SIGNAL_INTRO_COMPLETIONS_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return parsed as DailySignalIntroCompletions;
  } catch {
    return {};
  }
}

function hasCompletedDailySignalIntro(anonId: string, dailyKey: string) {
  return Boolean(readDailySignalIntroCompletions()[dailySignalIntroCompletionKey(anonId, dailyKey)]);
}

function markDailySignalIntroComplete(anonId: string, dailyKey: string) {
  if (typeof window === "undefined") return;
  try {
    const completions = {
      ...readDailySignalIntroCompletions(),
      [dailySignalIntroCompletionKey(anonId, dailyKey)]: new Date().toISOString(),
    };
    window.localStorage.setItem(DAILY_SIGNAL_INTRO_COMPLETIONS_KEY, JSON.stringify(completions));
  } catch {
    // The daily receipt still prevents a second reveal; this only avoids re-showing the intro.
  }
}

type RoomShortcutData = {
  title: string;
  body: string;
  href: string;
  icon: LucideIcon;
  color: string;
  tint: string;
};

// Paper ink is the fallback; the dark theme supplies --hint-home-* overrides.
const REFERENCE_TYPE = {
  ink: "var(--hint-home-ink, #34313a)",
  inkSoft: "var(--hint-home-ink, #46414b)",
  body: "var(--hint-home-body, #5d5660)",
  muted: "var(--hint-home-muted, #746d75)",
  label: "var(--hint-home-muted, #716b72)",
  faint: "var(--hint-home-faint, #8d858d)",
  purple: "var(--hint-home-accent, #a97fac)",
  purpleDeep: "var(--hint-home-accent, #926a96)",
  score: "var(--hint-home-score, #9d85ad)",
  warm: "var(--hint-home-warm, #b58d71)",
} as const;

function compactCardKeyword(keyword?: string) {
  return keyword?.split(/[·・,|/]/)[0]?.trim();
}

function referenceThemeTitle(report: DailyReport) {
  return compactCardKeyword(report.card.keyword) || report.card.cardName || report.title;
}

function referenceThemeLine(report: DailyReport) {
  return report.card.do || report.card.themeNote || report.summary;
}

const REFERENCE_SCORE_ICONS: Record<DailyScore["key"], LucideIcon> = {
  love: Heart,
  wealth: Coins,
  career: BriefcaseBusiness,
  study: BookOpen,
  people: UsersRound,
};

function referenceDailyCardImage(cardId: string) {
  return (
    getTarotCardImage(cardId, "hint-classic") ??
    getTarotCardImage(cardId)
  );
}

function referenceDailyCardReading(report: DailyReport): SkyCardReading {
  if (report.card.skyGuided) {
    return generateSkyCardReading({
      cardId: report.card.cardId,
      cardName: report.card.cardName,
      cardWhisper: report.card.whisper,
      sky: report.card.skyGuided,
      tone: report.card.skyGuided.tone,
    });
  }

  return {
    shortAnswer: report.card.whisper,
    cardMeaning: report.card.whisper,
    whatThisMeans: report.card.themeNote ?? report.summary,
    followUpChips: {
      en: ["What should I do next?", "What am I avoiding?", "What needs attention?"],
      zh: ["接下来可以做什么？", "我在回避什么？", "什么需要关注？"],
      es: ["¿Qué hago ahora?", "¿Qué estoy evitando?", "¿Qué necesita atención?"],
      ja: ["次に何をしよう？", "何を避けている？", "何に目を向けよう？"],
      ko: ["다음에 무엇을 할까요?", "무엇을 피하고 있나요?", "무엇을 살펴볼까요?"],
    }[report.language ?? "en"],
    whyThisCard: [report.card.themeNote ?? "This card is today's strongest tarot signal."],
  };
}

function ReferenceFloatingHintCard({
  revealed,
  revealing,
  receiptReady,
  report,
  onActivate,
}: {
  revealed: boolean;
  revealing: boolean;
  receiptReady: boolean;
  report: DailyReport;
  onActivate: () => void;
}) {
  const cardImage = referenceDailyCardImage(report.card.cardId);

  return (
    <motion.button
      type="button"
      disabled={!receiptReady || revealing}
      aria-busy={revealing ? "true" : "false"}
      aria-label={
        revealed
          ? `${translateText("Today's tarot card", report.language)}: ${report.card.cardName}`
          : receiptReady
            ? translateText("Reveal today's Hint card", report.language)
            : translateText("Preparing today's Hint card", report.language)
      }
      onClick={onActivate}
      data-testid="home-reveal-trigger"
      className="hint-pressable pointer-events-auto absolute z-10 border-0 bg-transparent p-0 text-left outline-none focus-visible:ring-2 focus-visible:ring-[#fff1cf] focus-visible:ring-offset-2 focus-visible:ring-offset-transparent disabled:cursor-wait disabled:opacity-85"
      style={{ position: "absolute", overflow: "visible", right: 16, top: 13, height: 190, width: 106, perspective: 620 }}
      whileTap={receiptReady && !revealing ? { scale: 0.985 } : undefined}
    >
      <motion.span
        className="relative z-10 block h-full w-full"
        animate={{
          y: [0, -3, 0],
          rotate: revealing ? [-0.25, 0.65, -0.1] : [-0.2, 0, -0.2],
          rotateY: revealing ? [-30, 44, -26] : [-30, -26, -30],
          rotateX: revealing ? [0.6, 1.2, 0.5] : [0.8, 0.3, 0.8],
        }}
        transition={{
          y: { duration: 5.6, repeat: Infinity, ease: "easeInOut" },
          rotate: { duration: 5.6, repeat: Infinity, ease: "easeInOut" },
          rotateY: revealing ? { duration: 0.9, ease: [0.45, 0, 0.2, 1] } : { duration: 6.8, repeat: Infinity, ease: "easeInOut" },
          rotateX: { duration: 6.8, repeat: revealing ? 0 : Infinity, ease: "easeInOut" },
        }}
        style={{
          transformStyle: "preserve-3d",
          transformOrigin: "43% 52%",
          filter: "drop-shadow(0 18px 24px rgba(86,58,116,0.06))",
        }}
      >
      <span
        aria-hidden
        className="absolute -right-[12px] top-[8px] h-[calc(100%-12px)] w-[82%] rounded-[16px] border"
        style={{
          background: "linear-gradient(155deg, rgba(255,242,224,0.48), rgba(177,139,181,0.18))",
          borderColor: "rgba(255,239,209,0.20)",
          transform: "translateZ(-17px) rotateY(9deg) skewY(0.65deg)",
          boxShadow: "10px 14px 24px rgba(77,50,105,0.06)",
        }}
      />
      <span
        aria-hidden
        className="absolute -right-[3px] top-[7px] h-[calc(100%-8px)] w-[14px] rounded-r-[18px] border"
        style={{
          background: "linear-gradient(90deg, rgba(255,250,236,0.98), rgba(242,222,216,0.82) 36%, rgba(202,174,207,0.46) 78%, rgba(119,93,145,0.20))",
          borderColor: "rgba(255,233,203,0.36)",
          transform: "translateZ(-2px) rotateY(6deg)",
          boxShadow: "inset 3px 0 0 rgba(255,255,255,0.42), 5px 8px 14px rgba(85,58,108,0.055)",
        }}
      />
      <motion.div
        className="relative h-full w-full overflow-hidden rounded-[15px] border-2"
        animate={{ scale: revealed ? [1, 1.018, 1.006] : 1 }}
        transition={{ duration: 0.52, ease: "easeOut" }}
        style={{
          background:
            "radial-gradient(circle at 52% 51%, rgba(255,239,178,0.50), transparent 14%), radial-gradient(circle at 48% 36%, rgba(255,252,238,0.18), transparent 25%), radial-gradient(circle at 82% 14%, rgba(255,255,255,0.13), transparent 20%), linear-gradient(158deg, rgba(232,205,216,0.76), rgba(200,166,196,0.74) 38%, rgba(165,135,184,0.76) 70%, rgba(121,98,154,0.72) 100%)",
          backgroundPosition: "center",
          backgroundSize: "cover",
          borderColor: "rgba(255,242,219,0.82)",
          boxShadow:
            "inset 0 1px 0 rgba(255,255,255,0.80), inset 0 0 0 1px rgba(255,238,206,0.48), inset 0 -18px 26px rgba(88,58,107,0.06), 0 0 0 1px rgba(255,246,226,0.24)",
        }}
      >
        {revealed && cardImage ? (
          <SafeImage
            src={cardImage}
            alt={report.card.cardName}
            loading="eager"
            className="absolute inset-0 z-[2] h-full w-full object-contain"
            fallbackClassName="absolute inset-0 z-[2] h-full w-full rounded-[15px]"
            fallbackLabel={report.card.cardName}
          />
        ) : null}
        {revealed ? (
          <>
            <span
              aria-hidden
              className="absolute inset-0 z-[3]"
              style={{
                background:
                  "linear-gradient(112deg, rgba(255,255,255,0.26), transparent 28%, transparent 66%, rgba(255,238,202,0.18))",
                mixBlendMode: "screen",
              }}
            />
            <motion.span
              aria-hidden
              className="absolute inset-[-3px] z-[4] rounded-[17px]"
              style={{
                boxShadow:
                  "inset 0 0 0 2px rgba(255,239,204,0.88), 0 0 15px rgba(255,223,157,0.40), 0 0 28px rgba(255,235,189,0.18)",
              }}
              animate={{ opacity: [0.58, 1, 0.64] }}
              transition={{ duration: 1.7, repeat: Infinity, ease: "easeInOut" }}
            />
          </>
        ) : null}
        <span
          aria-hidden
          className="absolute inset-[-2px] rounded-[16px]"
          style={{
            boxShadow:
              "inset 0 0 0 2px rgba(255,249,230,0.46), inset -7px 0 0 rgba(255,244,221,0.34), inset 2px 0 0 rgba(255,246,226,0.20), 0 0 7px rgba(255,236,203,0.14)",
          }}
        />
        <span
          aria-hidden
          className="absolute bottom-[-8px] left-1/2 h-9 w-[92%] -translate-x-1/2 rounded-full"
          style={{
            background: "radial-gradient(ellipse, rgba(255,246,218,0.30), rgba(255,232,196,0.10) 54%, transparent 75%)",
            filter: "blur(3px)",
          }}
        />
        <span
          aria-hidden
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(112deg, rgba(255,255,255,0.26), transparent 30%, transparent 62%, rgba(255,239,204,0.16)), radial-gradient(circle at 80% 20%, rgba(255,255,255,0.16), transparent 18%)",
            mixBlendMode: "screen",
          }}
        />
        <motion.span
          aria-hidden
          className="absolute inset-y-[-8%] left-[-52%] w-[38%] rotate-12 rounded-full"
          style={{
            background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.38), rgba(255,244,211,0.20), transparent)",
            filter: "blur(4px)",
          }}
          animate={{ x: ["0%", "430%"], opacity: [0, 0.9, 0] }}
          transition={{ duration: 4.8, repeat: Infinity, repeatDelay: 1.4, ease: "easeInOut" }}
        />
        <span
          className="absolute inset-[8px] rounded-[9px] border"
          style={{ borderColor: "rgba(255,232,194,0.46)" }}
        />
        <span
          className="absolute inset-[16px] rounded-[7px] border"
          style={{ borderColor: "rgba(255,244,220,0.13)" }}
        />
        <svg
          viewBox="0 0 106 172"
          className="absolute inset-0 h-full w-full transition-opacity duration-500"
          style={{ opacity: 1 }}
        >
          <defs>
            <linearGradient id="reference-card-foil" x1="0" x2="1" y1="0" y2="1">
              <stop offset="0" stopColor="#fff4d2" stopOpacity="0.96" />
              <stop offset="0.48" stopColor="#fff4d2" stopOpacity="0.46" />
              <stop offset="1" stopColor="#ffffff" stopOpacity="0.70" />
            </linearGradient>
            <radialGradient id="reference-card-star" cx="50%" cy="50%" r="50%">
              <stop offset="0" stopColor="#fffff6" stopOpacity="0.98" />
              <stop offset="0.42" stopColor="#ffe897" stopOpacity="0.94" />
              <stop offset="1" stopColor="#ffe897" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect x="10" y="9" width="86" height="154" rx="10" fill="none" stroke="url(#reference-card-foil)" strokeWidth="1.35" />
          <rect x="15" y="15" width="76" height="142" rx="8" fill="none" stroke="#fff0ca" strokeOpacity="0.58" strokeWidth="0.78" />
          <rect x="20" y="24" width="66" height="124" rx="7" fill="none" stroke="#fff4d6" strokeOpacity="0.36" strokeWidth="0.64" />
          <g fill="none" stroke="#fff0ca" strokeOpacity="0.60" strokeLinecap="round" strokeWidth="0.70">
            <path d="M23 25 C28 17 38 16 45 23" />
            <path d="M27 21 C27 30 34 31 39 25" opacity="0.70" />
            <path d="M25 31 C31 29 34 32 35 38" opacity="0.58" />
            <path d="M60 23 C67 16 77 17 82 25" />
            <path d="M67 25 C72 31 79 30 79 21" opacity="0.70" />
            <path d="M71 38 C72 32 75 29 81 31" opacity="0.58" />
            <path d="M23 147 C28 155 38 156 45 149" />
            <path d="M27 151 C27 142 34 141 39 147" opacity="0.70" />
            <path d="M25 141 C31 143 34 140 35 134" opacity="0.58" />
            <path d="M60 149 C67 156 77 155 82 147" />
            <path d="M67 147 C72 141 79 142 79 151" opacity="0.70" />
            <path d="M71 134 C72 140 75 143 81 141" opacity="0.58" />
            <path d="M53 33 C67 59 67 113 53 139 C39 113 39 59 53 33Z" opacity="0.48" />
            <path d="M25 86 C41 73 65 73 81 86 C65 99 41 99 25 86Z" opacity="0.28" />
            <path d="M31 79 C42 64 62 63 75 78" opacity="0.20" />
            <path d="M31 93 C42 108 62 109 75 94" opacity="0.20" />
            <path d="M33 39 C44 63 45 110 33 133" opacity="0.16" />
            <path d="M73 39 C62 63 61 110 73 133" opacity="0.16" />
            <path d="M53 37 L53 134" opacity="0.18" />
            <path d="M29 50 C44 43 62 43 77 50" opacity="0.18" />
            <path d="M29 122 C44 129 62 129 77 122" opacity="0.18" />
          </g>
          <g fill="#fff7dc" opacity="0.76">
            <circle cx="31" cy="58" r="1" />
            <circle cx="43" cy="45" r="0.85" />
            <circle cx="57" cy="55" r="0.92" />
            <circle cx="73" cy="43" r="0.85" />
            <circle cx="68" cy="67" r="0.72" />
            <circle cx="37" cy="76" r="0.64" />
            <circle cx="78" cy="83" r="0.74" />
            <circle cx="30" cy="124" r="0.78" />
            <circle cx="46" cy="112" r="0.86" />
            <circle cx="58" cy="121" r="0.78" />
            <circle cx="76" cy="111" r="0.86" />
          </g>
          <circle cx="53" cy="86" r="34" fill="url(#reference-card-star)" opacity="0.24" />
          <g stroke="#f5d399" strokeOpacity="0.46" strokeLinecap="round" strokeWidth="0.54">
            <path d="M53 62 L53 110" />
            <path d="M31 86 L75 86" />
            <path d="M38 71 L68 101" />
            <path d="M68 71 L38 101" />
            <path d="M45 65 L61 107" opacity="0.46" />
            <path d="M61 65 L45 107" opacity="0.46" />
            <path d="M34 76 L72 96" opacity="0.42" />
            <path d="M72 76 L34 96" opacity="0.42" />
          </g>
          <g fill="#fff3c8" opacity="0.92">
            <path d="M53 57 L58 80.5 L80 86 L58 91.5 L53 115 L48 91.5 L26 86 L48 80.5Z" />
            <path d="M53 43 L55.4 82 L64 86 L55.4 90 L53 129 L50.6 90 L42 86 L50.6 82Z" opacity="0.56" />
            <circle cx="53" cy="86" r="4.1" />
            <circle cx="32" cy="36" r="1.1" />
            <circle cx="78" cy="51" r="0.9" />
            <circle cx="72" cy="132" r="1.05" />
            <circle cx="35" cy="116" r="0.85" />
          </g>
          <g stroke="#fff7de" strokeOpacity="0.92" strokeLinecap="round" strokeWidth="0.78">
            <path d="M27 69 L27 75 M24 72 L30 72" />
            <path d="M80 99 L80 107 M76 103 L84 103" />
            <path d="M68 31 L68 35 M66 33 L70 33" opacity="0.72" />
            <path d="M38 101 L38 105 M36 103 L40 103" opacity="0.58" />
            <path d="M74 72 L74 76 M72 74 L76 74" opacity="0.58" />
          </g>
        </svg>
        <span
          className="absolute inset-y-0 left-0 w-[46%]"
          style={{ background: "linear-gradient(105deg, rgba(255,255,255,0.22), rgba(255,255,255,0.04) 54%, transparent)" }}
        />
        <span
          aria-hidden
          className="absolute bottom-[13px] left-1/2 h-[2px] w-9 -translate-x-1/2 rounded-full"
          style={{ background: "rgba(255,238,205,0.52)", boxShadow: "0 0 14px rgba(255,238,205,0.50)" }}
        />
      </motion.div>
      </motion.span>
    </motion.button>
  );
}

function ReferenceHeroArt({
  className = "",
  revealed,
  revealing,
  receiptReady,
  report,
  onCardActivate,
}: {
  className?: string;
  revealed: boolean;
  revealing: boolean;
  receiptReady: boolean;
  report: DailyReport;
  onCardActivate: () => void;
}) {
  return (
    <div
      className={["pointer-events-none grid place-items-center overflow-visible", className].join(" ")}
      style={{ position: "absolute", inset: 0 }}
    >
      <ReferenceFloatingHintCard
        revealed={revealed}
        revealing={revealing}
        receiptReady={receiptReady}
        report={report}
        onActivate={onCardActivate}
      />
    </div>
  );
}

export function ReferenceDailyRevealOverlay({
  open,
  revealing,
  fresh = true,
  report,
  checkInCredits = null,
  onClose,
  onCardRevealed,
  onRevealFeedback,
  reviewControls,
}: {
  open: boolean;
  revealing: boolean;
  fresh?: boolean;
  report: DailyReport;
  checkInCredits?: number | null;
  onClose: () => void;
  onCardRevealed: () => void;
  onRevealFeedback?: () => void;
  reviewControls?: ReactNode;
}) {
  const { t } = useLanguage();
  const { reduced, pageVisible } = useMotionPolicy();
  const playGuideGesture = useHintGuideGesture();
  const reading = useMemo(() => referenceDailyCardReading(report), [report]);
  const cardImage = referenceDailyCardImage(report.card.cardId);
  const keyword = report.card.keyword?.split("·")[0]?.trim() || report.card.cardName;
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const saveConfirmed = useRef(false);
  const feedback = useTodayFeedbackScope();
  const cueKey = `${report.date}:${report.card.cardId}:${open}:${fresh}`;
  const revealCue = useRef({ key: cueKey, fired: false, epoch: feedback.capture() });
  if (revealCue.current.key !== cueKey) revealCue.current = { key: cueKey, fired: false, epoch: feedback.capture() };
  const opener = useRef<HTMLElement | null>(null);
  const delivery = useDailyDelivery({ open, fresh, preparing: revealing, identity: report.date + ':' + report.card.cardId, cardBack: SKY_DECK_CARD_BACK_IMAGE });

  useEffect(() => {
    if (!open) return;
    const refresh = () => {
      saveConfirmed.current = getCardCollectionSummary().cards.some(card => card.cardId === report.card.cardId && card.unlocked);
      setSaved(saveConfirmed.current);
    };
    refresh();
    setSaveError(false);
    const unlocks = subscribeToLocalCollectionUnlocks(refresh);
    const readings = subscribeToLocalDailyReadings(refresh);
    return () => { unlocks(); readings(); };
  }, [open, report.card.cardId]);

  function saveCard() {
    if (!open || saved || saveConfirmed.current || revealing || !detailsReady) return;
    const epoch = feedback.capture();
    const result = saveLocalCollectionUnlock(report.card.cardId, "daily");
    saveConfirmed.current = Boolean(result);
    setSaved(Boolean(result));
    setSaveError(!result);
    playGuideGesture?.(result ? "celebration" : "reassure");
    if (result) feedback.deliver("complete", epoch);
  }

  function announceRevealFeedback() {
    const cue = revealCue.current;
    if (!open || revealing || !fresh || cue.key !== cueKey || cue.fired) return;
    cue.fired = true;
    if (onRevealFeedback) onRevealFeedback();
    else feedback.deliver("reveal", cue.epoch);
  }

  const { flipped, detailsReady, rotation, flip: handleFlipCard } = useDailyReveal({
    open, preparing: revealing || delivery.active, fresh, identity: report.date + ':' + report.card.cardId,
    delivered: delivery.delivered,
    onRevealed: () => {
      // Reduced motion has no turn callback: use the same single reveal cue
      // when the confirmed card becomes immediately readable.
      if (reduced) announceRevealFeedback();
      onCardRevealed();
    },
    onFlip: announceRevealFeedback,
  });
  const still = reduced || !pageVisible;

  if (!open || typeof document === "undefined") return null;

  return <Dialog open={open} onOpenChange={next => { if (!next) onClose(); }}>
    <DialogPortal>
    <DialogSurface asChild aria-describedby={undefined} onOpenAutoFocus={() => {
      opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }} onCloseAutoFocus={event => {
      event.preventDefault();
      const target = opener.current?.isConnected && opener.current !== document.body ? opener.current
        : document.querySelector<HTMLElement>('[data-testid="home-reveal-trigger"]');
      target?.focus();
    }}>
    <motion.div
      className="hint-daily-reveal-scroll fixed inset-0 z-[200] overflow-x-hidden overflow-y-auto px-5 pb-[calc(1.1rem+var(--hint-safe-bottom))] pt-[calc(1.35rem+var(--hint-safe-top))] outline-none"
      data-testid="home-daily-reveal"
      data-review-controls={import.meta.env.DEV && reviewControls ? "true" : undefined}
      aria-label={flipped ? `${translateText("Today's tarot card", report.language)}: ${report.card.cardName}`
        : translateText("Today's tarot card", report.language)}
      initial={reduced ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.28, ease: "easeOut" }}
    >
      <DialogTitle className="sr-only">{flipped ? report.card.cardName : translateText("Today's tarot card", report.language)}</DialogTitle>
      <div
        aria-hidden
        className="fixed inset-0"
        style={{
          background:
            "radial-gradient(circle at 50% 34%, rgba(255,223,162,0.15), transparent 34%), radial-gradient(circle at 52% 61%, rgba(181,133,190,0.10), transparent 42%), rgba(16, 14, 17, 0.96)",
          backdropFilter: "blur(13px) saturate(0.84)",
          WebkitBackdropFilter: "blur(13px) saturate(0.84)",
        }}
      />
      <span
        aria-hidden
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(180deg, rgba(0,0,0,0.20), transparent 20%, rgba(0,0,0,0.16) 100%), radial-gradient(circle at 50% 48%, rgba(255,241,197,0.08), transparent 36%)",
        }}
      />
      <span
        aria-hidden
        className="fixed left-1/2 top-[20%] h-[36rem] w-[min(28rem,100vw)] -translate-x-1/2 rounded-full opacity-70"
        style={{
          background: "radial-gradient(ellipse, rgba(255,222,153,0.16), rgba(118,82,133,0.08) 44%, transparent 72%)",
          filter: "blur(22px)",
        }}
      />
      <button
        type="button"
        aria-label={translateText("Close", report.language)}
        className="hint-pressable absolute z-20 grid h-11 w-11 place-items-center rounded-full border"
        onClick={onClose}
        style={{
          position: "absolute",
          left: "1.75rem",
          top: "calc(1.45rem + var(--hint-safe-top))",
          color: "rgba(255,248,236,0.92)",
          background: "rgba(255,244,222,0.050)",
          borderColor: "rgba(236,205,154,0.42)",
          boxShadow: "0 10px 26px rgba(0,0,0,0.18), inset 0 1px 0 rgba(255,255,255,0.13)",
          backdropFilter: "blur(5px)",
          WebkitBackdropFilter: "blur(5px)",
        }}
      >
        <ArrowLeft size={20} strokeWidth={1.8} />
      </button>
      <div className="absolute z-20 left-1/2 top-[calc(var(--hint-safe-top)+0.1rem)] -translate-x-1/2">
        <HintGuideSlot priority={210}
          delivery={delivery.slot}
          context={dailyGuideContext({ ready: !revealing, revealed: detailsReady, opening: fresh && !detailsReady, error: saveError })}
          className="h-[72px] w-[72px]" />
      </div>

      <button
        type="button"
        aria-label={t(saved ? "quality.savedLocal" : saveError ? "quality.saveRetry" : "quality.saveCollection")}
        aria-pressed={saved}
        disabled={saved || revealing || !detailsReady}
        onClick={saveCard}
        data-testid="home-save-card"
        className="hint-pressable absolute z-20 grid h-11 w-11 place-items-center rounded-full border disabled:opacity-60"
        style={{
          position: "absolute",
          right: "1.75rem",
          top: "calc(1.45rem + var(--hint-safe-top))",
          color: "rgba(255,248,236,0.90)",
          background: "rgba(255,244,222,0.050)",
          borderColor: "rgba(236,205,154,0.38)",
          boxShadow: "0 10px 26px rgba(0,0,0,0.18), inset 0 1px 0 rgba(255,255,255,0.13)",
          backdropFilter: "blur(5px)",
          WebkitBackdropFilter: "blur(5px)",
        }}
      >
        {saved ? <Check size={18} strokeWidth={1.7} /> : <Bookmark size={18} strokeWidth={1.7} />}
      </button>

      <motion.div
        className="relative z-10 mx-auto flex min-h-full w-full max-w-[430px] flex-col items-center text-center"
        initial={reduced || delivery.presentation ? false : { y: 18, scale: 0.97, filter: "blur(6px)" }}
        animate={{ y: 0, scale: 1, filter: "blur(0px)" }}
        transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
      >
        <div
          ref={delivery.target}
          aria-hidden={delivery.active || undefined}
          className="relative mt-[52px] h-[clamp(228px,34svh,326px)] w-[clamp(142px,21.15svh,203px)] shrink-0 min-[420px]:mt-[54px]"
          style={{ perspective: "1300px", visibility: delivery.materialVisible ? "visible" : "hidden" }}
        >
          <DailyCheckInReward active={detailsReady} credits={checkInCredits} />
          <motion.div className="pointer-events-none absolute inset-0" style={{ opacity: delivery.handoff }}>
          <motion.span
            aria-hidden
            className="absolute inset-[-42px] rounded-full"
            style={{
              background: "radial-gradient(ellipse at 50% 52%, rgba(255,226,154,0.38), rgba(224,178,103,0.16) 42%, transparent 70%)",
              filter: "blur(13px)",
            }}
            animate={{ opacity: still ? 0.5 : flipped ? [0.58, 0.88, 0.62] : [0.24, 0.44, 0.28], scale: still ? 1 : [0.96, 1.03, 0.98] }}
            transition={{ duration: 2.4, repeat: still ? 0 : Infinity, ease: "easeInOut" }}
          />
          <motion.span
            aria-hidden
            className="pointer-events-none absolute left-[-22px] top-[5%] h-[86%] w-[34px] rounded-full"
            style={{
              background: "linear-gradient(180deg, transparent, rgba(255,226,158,0.44) 18%, rgba(255,240,197,0.34) 54%, rgba(255,213,132,0.30) 82%, transparent)",
              filter: "blur(12px)",
            }}
            animate={{ opacity: still ? 0.5 : flipped ? [0.34, 0.66, 0.42] : 0.18 }}
            transition={{ duration: 2.2, repeat: flipped && !still ? Infinity : 0, ease: "easeInOut" }}
          />
          <motion.span
            aria-hidden
            className="pointer-events-none absolute right-[-24px] top-[4%] h-[88%] w-[38px] rounded-full"
            style={{
              background: "linear-gradient(180deg, transparent, rgba(255,230,164,0.52) 16%, rgba(255,244,207,0.42) 55%, rgba(255,214,130,0.34) 84%, transparent)",
              filter: "blur(13px)",
            }}
            animate={{ opacity: still ? 0.5 : flipped ? [0.42, 0.78, 0.48] : 0.20 }}
            transition={{ duration: 2.4, repeat: flipped && !still ? Infinity : 0, ease: "easeInOut", delay: 0.1 }}
          />
          <motion.span
            aria-hidden
            className="pointer-events-none absolute left-1/2 top-[9%] h-[82%] w-[118%] -translate-x-1/2 rounded-[28px]"
            style={{
              background: "radial-gradient(ellipse at 50% 48%, transparent 42%, rgba(255,232,169,0.16) 62%, transparent 78%)",
              filter: "blur(8px)",
            }}
            animate={{ opacity: still ? 0.5 : flipped ? [0.20, 0.42, 0.24] : 0.10 }}
            transition={{ duration: 2.7, repeat: flipped && !still ? Infinity : 0, ease: "easeInOut" }}
          />
          <motion.span
            aria-hidden
            className="pointer-events-none absolute left-1/2 top-[-22px] h-[42px] w-[104%] -translate-x-1/2 rounded-full"
            style={{
              background: "linear-gradient(90deg, transparent 1%, rgba(255,226,158,0.42) 12%, rgba(255,246,213,0.58) 50%, rgba(255,226,158,0.42) 88%, transparent 99%)",
              filter: "blur(10px)",
            }}
            animate={{ opacity: still ? 0.5 : flipped ? [0.46, 0.84, 0.52] : 0.16 }}
            transition={{ duration: 2.35, repeat: flipped && !still ? Infinity : 0, ease: "easeInOut" }}
          />
          <motion.span
            aria-hidden
            className="pointer-events-none absolute left-1/2 top-[-5px] h-[4px] w-[96%] -translate-x-1/2 rounded-full"
            style={{
              background: "linear-gradient(90deg, transparent, rgba(255,245,210,0.84) 16%, rgba(255,226,146,0.98) 50%, rgba(255,245,210,0.84) 84%, transparent)",
              boxShadow: "0 0 16px rgba(255,228,153,0.72), 0 0 34px rgba(239,190,103,0.32)",
            }}
            animate={{ opacity: still ? 0.5 : flipped ? [0.58, 1, 0.66] : 0.22 }}
            transition={{ duration: 1.9, repeat: flipped && !still ? Infinity : 0, ease: "easeInOut" }}
          />
          {REFERENCE_REVEAL_DUST.map((dot, index) => (
            <motion.span
              key={`reference-reveal-dust-${index}`}
              aria-hidden
              className="pointer-events-none absolute z-[2] rounded-full"
              style={{
                left: dot.left,
                top: dot.top,
                height: dot.size,
                width: dot.size,
                background: "rgba(255,226,150,0.92)",
                boxShadow: `0 0 ${8 + dot.size * 3}px rgba(255,222,137,${dot.glow})`,
              }}
              animate={{
                opacity: still ? 0.5 : flipped ? [0.18, 0.86, 0.26] : [0.05, 0.36, 0.10],
                scale: still ? 1 : flipped ? [0.78, 1.42, 0.90] : [0.72, 1.12, 0.80],
                y: still ? 0 : flipped ? [0, -3, 0] : [0, -2, 0],
              }}
              transition={{ duration: 2.6, repeat: still ? 0 : Infinity, ease: "easeInOut", delay: dot.delay }}
            />
          ))}
          </motion.div>
          <button
            type="button"
            disabled={revealing || delivery.active || flipped}
            onClick={handleFlipCard}
            className="hint-pressable relative z-10 h-full w-full rounded-[20px] border-0 bg-transparent p-0 text-left disabled:cursor-default"
            aria-label={flipped ? report.card.cardName : translateText(
              revealing || delivery.active ? "Opening Today’s Hint" : "Reveal Today’s Hint", report.language,
            )}
          >
            <motion.div
              className="relative h-full w-full"
              initial={reduced || !fresh || delivery.presentation ? false : { rotateZ: -2.5, y: 10, scale: 0.94 }}
              animate={{
                rotateZ: flipped || still || delivery.presentation ? 0 : [-2.5, -1.4, -2.5],
                y: flipped || still || delivery.presentation ? 0 : [10, 4, 10],
                scale: flipped || delivery.presentation ? 1 : 0.96,
              }}
              transition={{
                rotateZ: { duration: flipped ? 0.86 : 3.2, repeat: flipped ? 0 : Infinity, ease: "easeInOut" },
                y: { duration: flipped ? 0.86 : 3.2, repeat: flipped ? 0 : Infinity, ease: "easeInOut" },
                scale: { duration: 0.64, ease: "easeOut" },
              }}
              style={{ transformStyle: "preserve-3d", rotateY: rotation }}
            >
              <motion.div aria-hidden className="absolute inset-0 rounded-[20px]" style={{
                opacity: delivery.handoff, backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden",
                boxShadow: "0 0 20px rgba(255,216,139,0.32), 0 24px 58px rgba(0,0,0,0.34)",
              }} />
              <motion.div
                className="absolute inset-0 overflow-hidden rounded-[20px] border-[1.5px]"
                style={{
                  opacity: delivery.handoff,
                  backfaceVisibility: "hidden",
                  WebkitBackfaceVisibility: "hidden",
                  borderColor: "rgba(255,222,152,0.88)",
                  background: "linear-gradient(155deg, #071423, #0b1120 54%, #151123)",
                  boxShadow:
                    "0 0 0 1px rgba(255,246,214,0.28) inset",
                }}
              >
                {SKY_DECK_CARD_BACK_IMAGE ? (
                  <SafeImage
                    src={SKY_DECK_CARD_BACK_IMAGE}
                    alt="Tarot card back"
                    loading="eager"
                    className="h-full w-full object-cover"
                    fallbackClassName="h-full w-full rounded-[20px]"
                    fallbackLabel="Hint"
                  />
                ) : null}
                <span
                  aria-hidden
                  className="absolute inset-[-2px] rounded-[21px]"
                  style={{
                    boxShadow: "inset 0 0 0 2px rgba(255,231,171,0.48), 0 0 22px rgba(255,220,145,0.25)",
                  }}
                />
              </motion.div>
              <div
                className="reference-today-card-reveal absolute inset-0 overflow-hidden rounded-[20px] border-[2px]"
                style={{
                  backfaceVisibility: "hidden",
                  WebkitBackfaceVisibility: "hidden",
                  transform: "rotateY(180deg)",
                  borderColor: "rgba(255,228,164,0.96)",
                  background: "var(--hint-deck-card-bg)",
                  boxShadow:
                    "0 0 0 1px rgba(255,255,255,0.30) inset, 0 0 28px rgba(255,230,162,0.72), 0 0 68px rgba(239,190,103,0.30), 0 0 104px rgba(255,214,128,0.13), 0 28px 60px rgba(0,0,0,0.36)",
                }}
              >
                {cardImage ? (
                  <SafeImage
                    src={cardImage}
                    alt={report.card.cardName}
                    loading="eager"
                    className="h-full w-full object-contain"
                    fallbackClassName="h-full w-full rounded-[20px]"
                    fallbackLabel={report.card.cardName}
                  />
                ) : (
                  <CardSigil cardId={report.card.cardId} />
                )}
                <span
                  aria-hidden
                  className="absolute inset-0 rounded-[18px]"
                  style={{
                    background:
                      "linear-gradient(180deg, rgba(3,14,28,0.20), transparent 28%, rgba(4,14,28,0.18)), radial-gradient(circle at 50% 36%, transparent 38%, rgba(1,10,22,0.18) 100%)",
                    mixBlendMode: "multiply",
                  }}
                />
                <motion.span
                  aria-hidden
                  className="absolute inset-[-3px] rounded-[22px]"
                  style={{
                    boxShadow:
                      "inset 0 0 0 2px rgba(255,240,198,0.82), 0 0 20px rgba(255,230,168,0.72), 0 0 44px rgba(244,199,112,0.30)",
                  }}
                  animate={{ opacity: still ? 0.5 : flipped ? [0.78, 1, 0.82] : 0.64 }}
                  transition={{ duration: 1.65, repeat: flipped && !still ? Infinity : 0, ease: "easeInOut" }}
                />
                <motion.span
                  aria-hidden
                  className="absolute inset-y-[-18%] left-[-48%] w-[18%] rotate-12 rounded-full"
                  style={{
                    background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.28), rgba(255,231,170,0.18), transparent)",
                    filter: "blur(6px)",
                  }}
                  animate={flipped && !still ? { x: ["0%", "620%"], opacity: [0, 0.34, 0] } : { opacity: 0 }}
                  transition={{ duration: 3.2, repeat: flipped && !still ? Infinity : 0, repeatDelay: 1.45, ease: "easeInOut" }}
                />
              </div>
            </motion.div>
          </button>
          <motion.div className="pointer-events-none absolute inset-0" style={{ opacity: delivery.handoff }}>
          <motion.svg
            viewBox="0 0 320 104"
            className="pointer-events-none absolute -bottom-[52px] left-1/2 z-[3] h-[96px] w-[300px] -translate-x-1/2 min-[420px]:w-[326px]"
            aria-hidden
            animate={{ opacity: still ? 0.5 : flipped ? [0.76, 1, 0.82] : [0.30, 0.48, 0.34], scale: still ? 1 : flipped ? [0.98, 1.035, 1] : [0.94, 1, 0.96] }}
            transition={{ duration: 2.35, repeat: still ? 0 : Infinity, ease: "easeInOut" }}
          >
            <defs>
              <radialGradient id="referenceRevealBaseGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="rgba(255,249,224,0.95)" />
                <stop offset="38%" stopColor="rgba(255,224,154,0.42)" />
                <stop offset="68%" stopColor="rgba(224,176,100,0.14)" />
                <stop offset="100%" stopColor="rgba(255,220,152,0)" />
              </radialGradient>
              <filter id="referenceRevealBaseBlur" x="-20%" y="-80%" width="140%" height="260%">
                <feGaussianBlur stdDeviation="2.4" />
              </filter>
            </defs>
            <ellipse cx="160" cy="54" rx="106" ry="25" fill="url(#referenceRevealBaseGlow)" filter="url(#referenceRevealBaseBlur)" />
            <ellipse cx="160" cy="50" rx="76" ry="14" fill="rgba(255,249,226,0.20)" />
            <g fill="none" strokeLinecap="round">
              <ellipse cx="160" cy="52" rx="98" ry="18" stroke="rgba(255,246,213,0.82)" strokeWidth="1.15" />
              <ellipse cx="160" cy="52" rx="132" ry="31" stroke="rgba(236,197,128,0.48)" strokeWidth="0.92" />
              <ellipse cx="160" cy="52" rx="154" ry="39" stroke="rgba(223,176,101,0.20)" strokeWidth="0.72" />
              <ellipse cx="160" cy="50" rx="69" ry="9" stroke="rgba(255,252,238,0.68)" strokeWidth="0.72" />
            </g>
          </motion.svg>
          <motion.span
            aria-hidden
            className="absolute -bottom-[6px] left-1/2 h-px w-[82px] -translate-x-1/2 rounded-full"
            style={{ background: "rgba(255,241,204,0.72)", boxShadow: "0 0 18px rgba(255,222,150,0.65)" }}
            animate={{
              opacity: still ? 0.5 : flipped ? [0.50, 0.98, 0.64] : [0.24, 0.42, 0.28],
            }}
            transition={{ duration: 1.7, repeat: still ? 0 : Infinity, ease: "easeInOut" }}
          />
          </motion.div>
        </div>

        {!detailsReady ? (
          <motion.div
            className="mt-[64px] min-h-[142px]"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.36, ease: "easeOut" }}
          >
            <div className={delivery.active ? "sr-only" : undefined}>
            <p className="font-sans text-[10px] font-semibold uppercase tracking-[0.24em]" style={{ color: "rgba(224,187,237,0.86)" }}>
              <LocalizedText text={revealing ? "Preparing today’s tarot" : "Today’s tarot"} />
            </p>
            <p className="mt-2 font-serif text-[24px] font-medium leading-tight text-white/90">
              <LocalizedText text={delivery.active ? "Hint has a letter for you." : revealing ? "Your card is arriving." : "The card is turning."} />
            </p>
            <p className="mx-auto mt-3 max-w-[16rem] font-serif text-[14px] font-medium leading-snug text-white/58">
              <LocalizedText text={delivery.active ? "A little pause for today’s message." : revealing ? "One soft second while the daily pull settles." : "The back comes forward first, then opens into today’s message."} />
            </p>
            </div>
          </motion.div>
        ) : (
          <motion.div
            className="mt-[34px] w-full min-[420px]:mt-[36px]"
            initial={reduced || !fresh ? false : { opacity: 0, y: 16, filter: "blur(4px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            transition={{ duration: 0.46, ease: "easeOut" }}
          >
            {saveError && <p role="alert" className="mb-3 text-sm text-white">{t("quality.saveRetry")}</p>}
            <p className="font-sans text-[9.5px] font-semibold uppercase tracking-[0.24em]" style={{ color: "rgba(224,187,237,0.90)" }}><LocalizedText text={" Today’s tarot "} /></p>
            <h2 className="mt-2 font-serif text-[31px] font-medium leading-none text-white min-[420px]:text-[34px]">
              {report.card.cardName}
            </h2>
            <p className="mx-auto mt-2.5 max-w-[17rem] font-sans text-[9.5px] font-semibold uppercase tracking-[0.22em]" style={{ color: "rgba(219,181,232,0.88)" }}>
              {keyword}
            </p>
            <p className="mx-auto mt-3.5 line-clamp-5 max-w-[20rem] font-serif text-[14px] font-medium leading-[1.32] text-white/78 min-[420px]:text-[14.5px]">
              {reading.shortAnswer}
            </p>

            <div className="mx-auto mt-4 grid w-full max-w-[286px] gap-2">
              <Link
                href="/app/daily"
                className="hint-pressable inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 py-3 font-sans text-[13px] font-semibold"
                style={{
                  color: "rgba(86,62,96,0.90)",
                  background: "linear-gradient(145deg, rgba(244,211,247,0.96) 0%, rgba(214,174,224,0.96) 48%, rgba(192,151,207,0.94) 100%)",
                  boxShadow: "inset 0 1px 0 rgba(255,255,255,0.58), 0 18px 34px rgba(0,0,0,0.20), 0 0 24px rgba(226,181,232,0.25)",
                }}
              ><LocalizedText text={" Read interpretation "} /><Sparkles size={15} strokeWidth={1.5} />
              </Link>
              <button
                type="button"
                onClick={onClose}
                className="hint-pressable min-h-11 rounded-full border px-4 py-3 font-sans text-[13px] font-semibold disabled:opacity-60"
                style={{
                  color: "rgba(235,198,139,0.86)",
                  background: "rgba(255,244,222,0.035)",
                  borderColor: "rgba(229,193,138,0.42)",
                  boxShadow: "inset 0 1px 0 rgba(255,255,255,0.08)",
                  backdropFilter: "blur(5px)",
                  WebkitBackdropFilter: "blur(5px)",
                }}
              ><LocalizedText text={" Return to Today "} /></button>
            </div>
          </motion.div>
        )}
      </motion.div>
      {delivery.active && !revealing && <button type="button" onClick={delivery.skip} className="hint-pressable fixed bottom-[calc(24px+var(--hint-safe-bottom))] left-1/2 z-20 min-h-11 -translate-x-1/2 rounded-full border border-white/20 px-5 text-sm text-white/80" style={import.meta.env.DEV && reviewControls ? { bottom: "calc(88px + var(--hint-safe-bottom))" } : undefined}><LocalizedText text="Show my card" /></button>}
      {import.meta.env.DEV && reviewControls}
    </motion.div>
    </DialogSurface>
    </DialogPortal>
  </Dialog>;
}

function ReferenceHero({
  report,
  revealed,
  revealing,
  receiptReady,
  onReveal,
  statusMessage,
  onRetry,
}: {
  report: DailyReport;
  revealed: boolean;
  revealing: boolean;
  receiptReady: boolean;
  onReveal: () => void | Promise<void>;
  statusMessage?: string;
  onRetry?: () => void;
}) {
  const reading = useMemo(() => referenceDailyCardReading(report), [report]);
  const cardImage = referenceDailyCardImage(report.card.cardId);
  const failure = useSyncExternalStore(subscribeDeviceSession, getDeviceSessionFailure, () => null);
  const invite = failure === "invite" || failure === "inviteFull";
  const connection = DEVICE_CONNECTION_COPY[report.language ?? "en"];
  const retryRead = !receiptReady && !!onRetry;
  const action = revealed ? "View card again" : revealing ? "Opening Today’s Hint"
    : retryRead || statusMessage ? "Retry" : "Reveal Today’s Hint";
  const keyword = report.card.keyword?.split("·")[0]?.trim() || report.card.cardName;

  function handleRevealClick() {
    void Promise.resolve(onReveal());
  }

  return (
    <section data-daily-card-id={report.card.cardId} className="hint-home-hero" aria-labelledby="hint-home-card-title" data-revealed={revealed}>
      <motion.div
        key={revealed ? "revealed" : "waiting"}
        className="hint-home-hero-copy"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.42, ease: "easeOut" }}
      >
        <p className="hint-home-eyebrow hint-home-tarot-label"><LocalizedText text="Today’s tarot" /></p>
        <h2 id="hint-home-card-title" className="hint-home-card-title font-serif">
          {revealed ? report.card.cardName : <><LocalizedText text="Your Hint" /><br /><LocalizedText text="is" /> <em><LocalizedText text="waiting." /></em></>}
        </h2>
        {revealed && <p className="hint-home-keyword">{keyword}</p>}
        <p className="hint-home-card-copy font-serif">
          {revealed ? reading.shortAnswer : <LastDailyLetter today={report.date} />}
        </p>
        <div className="hint-home-hero-actions">
          <button
            type="button"
            disabled={revealing || (!receiptReady && !onRetry)}
            onClick={retryRead ? onRetry : handleRevealClick}
            aria-busy={!revealed && revealing ? "true" : "false"}
            data-testid={revealed ? "home-reveal-trigger" : retryRead ? "home-retry-action" : "home-reveal-action"} className="hint-pressable hint-home-reveal"
          >
            {retryRead && invite ? connection.connect : translateText(action, report.language)}
            <ArrowRight size={16} strokeWidth={1.4} aria-hidden />
          </button>
          {revealed && <DailyReceiptButton report={report} compact />}
        </div>
        {statusMessage && <p className="hint-home-sync-status" role="status">{retryRead && invite ? connection[failure] : statusMessage}</p>}
        {revealed && <NextLetterTime day={report.date} className="hint-home-sync-status" />}
        {onRetry && !retryRead && <button type="button" onClick={onRetry} className="hint-pressable inline-flex min-h-11 items-center px-3 underline">
          <LocalizedText text="Retry" />
        </button>}
      </motion.div>
      {revealed ? (
        <button
          type="button"
          onClick={handleRevealClick}
          className="hint-pressable hint-home-revealed-card"
          style={{ position: "absolute", overflow: "visible" }}
          aria-label={`${translateText("View card again", report.language)}: ${report.card.cardName}`}
        >
          <span className="hint-home-card-face">
            {cardImage ? (
              <SafeImage
                src={cardImage}
                alt={report.card.cardName}
                loading="eager"
                className="h-full w-full object-contain"
                fallbackClassName="h-full w-full rounded-[15px]"
                fallbackLabel={report.card.cardName}
              />
            ) : <CardSigil cardId={report.card.cardId} />}
            <motion.span
              aria-hidden
              className="absolute inset-[-2px] rounded-[16px]"
              style={{ boxShadow: "inset 0 0 0 2px rgba(255,242,214,0.78), 0 0 14px rgba(255,225,168,0.36)" }}
              animate={{ opacity: [0.56, 0.92, 0.60] }}
              transition={{ duration: 1.7, repeat: Infinity, ease: "easeInOut" }}
            />
          </span>
        </button>
      ) : (
        <ReferenceHeroArt
          className="hint-home-hero-art"
          revealed={false}
          revealing={revealing}
          receiptReady={receiptReady}
          report={report}
          onCardActivate={handleRevealClick}
        />
      )}
    </section>
  );
}

/** Shown where a number will be once today's card is turned. */
const SEALED_VALUE = "–";

function ReferenceScoreItem({ score, sealed = false }: { score: DailyScore; sealed?: boolean }) {
  const Icon = REFERENCE_SCORE_ICONS[score.key];
  return (
    <div className="hint-home-score">
      <div className="hint-home-score-label">
        <Icon size={16} strokeWidth={1.35} style={{ color: score.tone }} aria-hidden />
        <span>{score.label}</span>
      </div>
      <span className="hint-home-score-number font-serif" aria-hidden={sealed || undefined}>{sealed ? SEALED_VALUE : score.score}</span>
    </div>
  );
}

function ReferenceEnergyValue({ score, sealed = false }: { score: number; sealed?: boolean }) {
  return (
    <div className="hint-home-energy-value" aria-hidden={sealed || undefined}>
      <span className="font-serif" style={{ color: REFERENCE_TYPE.score }}>{sealed ? SEALED_VALUE : score}</span>
      <span className="hint-home-energy-total">/100</span>
    </div>
  );
}

function ReferenceEnergyPanel({ report, receiptReady, revealed, unavailable }: { report: DailyReport; receiptReady: boolean; revealed: boolean; unavailable: boolean }) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const scores = report.scores;
  // Today's energy, theme and scores belong to today's card: nothing of them shows until it is turned.
  const sealed = !revealed;

  function toggleDetails() {
    triggerFeedback("select");
    setDetailsOpen((open) => !open);
  }

  return (
    <section id="today-summary" className="hint-home-energy" data-sealed={sealed ? "true" : undefined} aria-label={translateText("Today’s energy", report.language)}>
      <div className="hint-home-energy-summary">
        <div>
          <p className="hint-home-eyebrow"><LocalizedText text="Today’s energy" /></p>
          <ReferenceEnergyValue score={report.overallScore} sealed={sealed} />
        </div>
        <div className="hint-home-theme">
          <p className="hint-home-eyebrow"><LocalizedText text="Today’s theme" /></p>
          <p className="hint-home-theme-title font-serif" aria-hidden={!receiptReady || sealed || undefined}>{receiptReady && !sealed ? referenceThemeTitle(report) : "\u00a0"}</p>
          <p className="hint-home-theme-copy font-serif" role={receiptReady ? undefined : "status"}>{unavailable ? "—" : !receiptReady ? <LocalizedText text="Checking today's signal..." /> : sealed ? <LocalizedText text="Flip today’s card to see your energy." /> : referenceThemeLine(report)}</p>
        </div>
      </div>
      <div className="hint-home-scores">
        {scores.map((score) => <ReferenceScoreItem key={score.key} score={score} sealed={sealed} />)}
      </div>
      <button
        type="button"
        onClick={toggleDetails}
        aria-expanded={detailsOpen}
        aria-controls="hint-home-energy-details"
        disabled={!receiptReady || sealed}
        className="hint-pressable hint-home-details-link font-serif"
      >
        <span><LocalizedText text="See details" /></span>
        <ArrowRight size={16} strokeWidth={1.5} aria-hidden
          style={{ transform: detailsOpen ? "rotate(90deg)" : undefined, transition: "transform 180ms ease" }} />
      </button>
      {detailsOpen && receiptReady && !sealed ? (
        <div id="hint-home-energy-details" className="hint-home-energy-details hint-home-detail-content">
          <ReferenceEnergyDetails report={report} />
        </div>
      ) : null}
    </section>
  );
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function polishSkyLogicLine(line: string, cardId: string | undefined, cardName: string) {
  if (!cardId) return line;
  return line.replace(new RegExp(`\\b${escapeRegExp(cardId)}\\b`, "i"), cardName);
}

const SKY_BODY_COPY: Record<string, { why: string; brings: string }> = {
  sun: {
    why: "The Sun describes identity, clarity, and the part of you that wants to be seen plainly.",
    brings: "It can bring confidence, visibility, and a clearer sense of direction.",
  },
  moon: {
    why: "The Moon describes emotional rhythm, instinct, and what your body notices before your mind explains it.",
    brings: "It can bring mood, intuition, memory, and a need for emotional honesty.",
  },
  mercury: {
    why: "Mercury describes language, timing, questions, and the way information moves through the day.",
    brings: "It can bring messages, decisions, useful conversations, or a cleaner way to say the truth.",
  },
  venus: {
    why: "Venus describes affection, desire, self-worth, pleasure, and the values behind your choices.",
    brings: "It can bring relationship mirrors, money/value questions, softness, attraction, or a need to receive better.",
  },
  mars: {
    why: "Mars describes will, friction, momentum, and the part of you that wants to act.",
    brings: "It can bring courage, urgency, tension, or the energy to move something forward.",
  },
  jupiter: {
    why: "Jupiter describes growth, belief, perspective, and where life wants more room.",
    brings: "It can bring openings, generosity, learning, or a bigger frame for the situation.",
  },
  saturn: {
    why: "Saturn describes limits, responsibility, patience, and what needs to become real.",
    brings: "It can bring boundaries, commitment, maturity, delayed timing, or the need to choose carefully.",
  },
  neptune: {
    why: "Neptune describes dreams, sensitivity, longing, and places where the facts can blur.",
    brings: "It can bring imagination, compassion, confusion, or a reminder to check the story against reality.",
  },
  pluto: {
    why: "Pluto describes attachment, release, power, and the pattern underneath the obvious pattern.",
    brings: "It can bring transformation, intensity, truth beneath the surface, or a clean ending.",
  },
};

const SKY_ASPECT_COPY: Record<NonNullable<SkySignal["aspect"]>, { why: string; brings: string }> = {
  conjunct: {
    why: "A conjunction blends two signals together, so the theme becomes louder and harder to ignore.",
    brings: "It can bring concentration: one issue asks for your full attention.",
  },
  sextile: {
    why: "A sextile opens a quieter door; the signal is useful if you choose to work with it.",
    brings: "It can bring cooperation, small openings, and a chance to make something easier.",
  },
  square: {
    why: "A square creates pressure, which is why this signal may feel impossible to dismiss.",
    brings: "It can bring friction, motivation, and a practical need to adjust your approach.",
  },
  trine: {
    why: "A trine lets energy flow more naturally, so the signal may arrive as ease or support.",
    brings: "It can bring grace, recovery, and a smoother path through the theme.",
  },
  opposite: {
    why: "An opposition puts two sides across from each other, asking for contrast and balance.",
    brings: "It can bring reflection, relationship mirrors, distance, or a choice that needs honesty.",
  },
};

const SKY_HOUSE_FOCUS: Record<number, string> = {
  1: "identity, first impressions, and what you are ready to claim",
  2: "self-worth, money, comfort, and what feels genuinely valuable",
  3: "messages, learning, siblings, neighbors, and the next honest conversation",
  4: "home, family, privacy, memory, and emotional roots",
  5: "creativity, desire, play, romance, and what wants to be expressed",
  6: "routines, health, service, and the small habits that change the day",
  7: "partnership, projection, attraction, and one-to-one dynamics",
  8: "intimacy, trust, shared resources, fear, and transformation",
  9: "meaning, belief, study, travel, and the bigger truth behind the moment",
  10: "career, direction, responsibility, and what is visible to others",
  11: "friends, community, hopes, networks, and the future you are moving toward",
  12: "rest, dreams, hidden feelings, closure, and what needs quiet space",
};

function formatEvidenceList(values: string[], fallback: string) {
  const unique = Array.from(new Set(values.filter(Boolean)));
  if (unique.length === 0) return fallback;
  if (unique.length === 1) return unique[0]!;
  if (unique.length === 2) return `${unique[0]} and ${unique[1]}`;
  return `${unique.slice(0, -1).join(", ")}, and ${unique[unique.length - 1]}`;
}

function skySignalSymbol(signal: SkySignal, index: number) {
  const bodies = signal.bodies.map((body) => body.toLowerCase());
  if (bodies.includes("moon")) return "☽";
  if (bodies.includes("venus")) return "♀";
  if (bodies.includes("mercury")) return "☿";
  if (bodies.includes("sun")) return "☉";
  if (bodies.includes("saturn")) return "♄";
  return index === 0 ? "☉" : "☽";
}

function themeLabelsForSignal(signal: SkySignal, fallbackLabels: string[]) {
  const labels = (signal.themes ?? []).map((theme) => THEME_LABELS[theme]).filter(Boolean);
  return labels.length > 0 ? labels : fallbackLabels;
}

function skySignalExplanation({
  signal,
  report,
  fallbackThemeLabels,
}: {
  signal: SkySignal;
  report: DailyReport;
  fallbackThemeLabels: string[];
}) {
  const bodies = signal.bodies.map((body) => body.toLowerCase());
  const bodyWhy = bodies.map((body) => SKY_BODY_COPY[body]?.why).filter(Boolean);
  const bodyBrings = bodies.map((body) => SKY_BODY_COPY[body]?.brings).filter(Boolean);
  const aspect = signal.aspect ? SKY_ASPECT_COPY[signal.aspect] : null;
  const houseFocus = signal.house ? SKY_HOUSE_FOCUS[signal.house] : null;
  const themes = formatEvidenceList(themeLabelsForSignal(signal, fallbackThemeLabels).slice(0, 3), "today's strongest theme");
  const bodyLine = formatEvidenceList(bodyWhy.slice(0, 2), "This is one of today's stronger sky signals.");
  const bringsLine = formatEvidenceList(bodyBrings.slice(0, 2), "It can make today's pattern easier to notice.");

  return {
    why: [
      `${signal.label} is one of the signals Hint used for today's card.`,
      bodyLine,
      aspect?.why,
      houseFocus ? `The house placement points it toward ${houseFocus}.` : null,
      `That is why ${report.card.cardName} leans toward ${themes}.`,
    ]
      .filter(Boolean)
      .join(" "),
    brings: [
      `It may bring ${themes} into focus today.`,
      bringsLine,
      aspect?.brings,
      "Use it as context for the hint, not as a fixed prediction.",
    ]
      .filter(Boolean)
      .join(" "),
  };
}

function ReferenceEnergyDetails({ report }: { report: DailyReport }) {
  const [activeEvidenceId, setActiveEvidenceId] = useState<string | null>(null);
  const sky = report.card.skyGuided;
  const reading = useMemo(
    () =>
      sky
        ? generateSkyCardReading({
            cardId: report.card.cardId,
            cardName: report.card.cardName,
            cardWhisper: report.card.whisper,
            sky,
            tone: sky.tone,
      })
        : null,
    [report.card.cardId, report.card.cardName, report.card.whisper, sky],
  );
  const evidenceSignals = useMemo(() => sky?.evidence?.slice(0, 2) ?? [], [sky?.evidence]);
  const activeEvidence = evidenceSignals.find((signal) => signal.id === activeEvidenceId) ?? null;
  const activeEvidenceExplanation = activeEvidence
    ? skySignalExplanation({
        signal: activeEvidence,
        report,
        fallbackThemeLabels: sky?.themeLabels ?? [],
      })
    : null;
  const detailLines = (reading?.whyThisCard ?? [report.card.themeNote ?? report.card.whisper, report.astrologyNote])
    .slice(0, 3)
    .map((line) => polishSkyLogicLine(line, sky?.selectedCardId ?? report.card.cardId, report.card.cardName));

  useEffect(() => {
    if (activeEvidenceId && !evidenceSignals.some((signal) => signal.id === activeEvidenceId)) {
      setActiveEvidenceId(null);
    }
  }, [activeEvidenceId, evidenceSignals]);

  return (
    <div className="hint-home-evidence">
      <div className="hint-home-evidence-signals">
        {evidenceSignals.map((signal, index) => {
          const selected = activeEvidenceId === signal.id;
          return (
            <button
              type="button"
              key={signal.id}
              aria-pressed={selected}
              onClick={() => {
                triggerFeedback("select");
                setActiveEvidenceId((current) => current === signal.id ? null : signal.id);
              }}
              className="hint-pressable hint-home-evidence-signal"
              data-selected={selected}
            >
              <span className="hint-home-signal-symbol" aria-hidden>{skySignalSymbol(signal, index)}</span>
              <span>{skySignalLabel(signal, report.language)}</span>
            </button>
          );
        })}
      </div>

      {activeEvidence && activeEvidenceExplanation ? (
        <motion.div
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18, ease: "easeOut" }}
          className="hint-home-detail-content hint-home-evidence-card"
          style={{
            background: "var(--hint-home-detail-bg, rgba(255,253,249,0.55))",
            borderColor: "var(--hint-home-detail-border, rgba(198, 165, 142, 0.048))",
            boxShadow: "var(--hint-home-detail-shadow, inset 0 1px 0 rgba(255,255,255,0.34))",
          }}
        >
          <p className="font-sans text-[10px] font-medium uppercase tracking-[0.18em]" style={{ color: REFERENCE_TYPE.faint }}>
            {skySignalLabel(activeEvidence, report.language)}
          </p>
          <div className="mt-1.5 grid gap-1.5">
            <p className="font-sans text-[12px] font-normal leading-snug" style={{ color: REFERENCE_TYPE.body }}>
              <span className="mr-1 font-medium uppercase tracking-[0.14em]" style={{ color: REFERENCE_TYPE.purpleDeep }}>
                Why
              </span>
              {activeEvidenceExplanation.why}
            </p>
            <p className="font-sans text-[12px] font-normal leading-snug" style={{ color: REFERENCE_TYPE.muted }}>
              <span className="mr-1 font-medium uppercase tracking-[0.14em]" style={{ color: REFERENCE_TYPE.warm }}>
                Brings
              </span>
              {activeEvidenceExplanation.brings}
            </p>
          </div>
        </motion.div>
      ) : null}

      <motion.div
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          className="hint-home-detail-content hint-home-evidence-card"
          style={{
            background: "var(--hint-home-detail-bg, linear-gradient(145deg, rgba(255,252,248,0.34), rgba(255,246,241,0.23)))",
            borderColor: "var(--hint-home-detail-border, rgba(198, 165, 142, 0.045))",
            boxShadow: "var(--hint-home-detail-shadow, inset 0 1px 0 rgba(255,255,255,0.24))",
          }}
        >
          <div className="grid gap-2">
            {detailLines.map((line, index) => (
              <p key={`${line}-${index}`} className="font-sans text-[12px] leading-snug" style={{ color: REFERENCE_TYPE.body }}>
                <span className="mr-1.5 text-[9px] uppercase tracking-[0.14em]" style={{ color: REFERENCE_TYPE.warm }}>
                  {index + 1}
                </span>
                {line}
              </p>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link
              href="/app/astrology"
              onPointerDown={() => triggerFeedback("select")}
              className="hint-pressable inline-flex min-h-11 items-center rounded-full border px-3 font-serif text-[12px] active:scale-[0.98]"
              style={{
                color: "var(--hint-home-chip-text, #836a7d)",
                background: "var(--hint-home-chip-bg, rgba(255, 251, 246, 0.52))",
                borderColor: "var(--hint-home-chip-border, rgba(198, 165, 142, 0.085))",
              }}
            ><LocalizedText text={" Open sky map "} /></Link>
            {sky ? (
              <Link
                href="/app/ask"
                onPointerDown={() => triggerFeedback("select")}
                className="hint-pressable inline-flex min-h-11 items-center rounded-full px-3 font-serif text-[12px] active:scale-[0.98]"
                style={{
                  color: "var(--hint-home-cta-text, #fff8f4)",
                  background: "var(--hint-home-cta-bg, linear-gradient(145deg, #9775a8, #765985))",
                  boxShadow: "var(--hint-home-cta-shadow, inset 0 1px 0 rgba(255,255,255,0.28), 0 10px 18px rgba(104,72,119,0.12))",
                }}
              ><LocalizedText text={" Ask about this hint "} /></Link>
            ) : null}
          </div>
      </motion.div>
    </div>
  );
}

function ReferenceSpaces({ cards }: { cards: RoomShortcutData[] }) {
  return (
    <section className="hint-home-spaces" aria-labelledby="hint-home-spaces-title">
      <div className="hint-home-spaces-header">
        <h3 id="hint-home-spaces-title" className="hint-home-eyebrow"><LocalizedText text="Your spaces" /></h3>
        <span aria-hidden className="hint-home-space-star">✦</span>
      </div>
      <div className="hint-home-spaces-grid">
        {cards.map((card, index) => {
          const Icon = card.icon;
          return (
            <motion.div
              key={card.title}
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.35 }}
              transition={{ delay: index * 0.05, duration: 0.38, ease: "easeOut" }}
              className="min-w-0"
            >
              <Link href={card.href} onPointerDown={() => triggerFeedback("select")} className="hint-pressable hint-home-space">
                <span className="hint-home-space-icon" style={{ color: card.color, background: card.tint }}>
                  <Icon size={23} strokeWidth={1.2} aria-hidden />
                </span>
                <span className="hint-home-space-copy">
                  <span className="hint-home-space-title font-serif"><LocalizedText text={card.title} /></span>
                  <span className="hint-home-space-description"><LocalizedText text={card.body} /></span>
                </span>
                <ChevronDown className="hint-home-space-chevron" size={12} strokeWidth={1.3} aria-hidden />
              </Link>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}

function ReferenceHomePage({
  report,
  roomShortcuts,
  dailyReceipt,
  dailyCardRevealed,
  dailyCardRevealing,
  dailyReceiptReady,
  receiptStatusMessage,
  receiptUnavailable,
  onRetryReceipt,
  dailyRevealOverlayOpen,
  dailyRevealFresh,
  dailyCheckInCredits,
  onReveal,
  onCloseRevealOverlay,
  onCardRevealed,
  onRevealFeedback,
}: {
  report: DailyReport;
  roomShortcuts: RoomShortcutData[];
  dailyReceipt: DailyReceipt | null;
  dailyCardRevealed: boolean;
  dailyCardRevealing: boolean;
  dailyReceiptReady: boolean;
  receiptStatusMessage?: string;
  receiptUnavailable: boolean;
  onRetryReceipt?: () => void;
  dailyRevealOverlayOpen: boolean;
  dailyRevealFresh: boolean;
  dailyCheckInCredits: number | null;
  onReveal: () => void | Promise<void>;
  onCloseRevealOverlay: () => void;
  onCardRevealed: () => void;
  onRevealFeedback: () => void;
}) {
  return (
    <div className="relative h-full w-full">
    <div
      className="reference-home-crisp hint-home-page relative h-full w-full overflow-x-hidden overflow-y-auto overscroll-none"
    >
      <div className="hint-home-content relative z-10 mx-auto w-full">
        <h1 className="sr-only"><LocalizedText text="Today" /></h1>

        <HomeCheckIn
          today={report.date}
          receipt={dailyReceipt}
          ready={dailyReceiptReady}
          unavailable={receiptUnavailable}
          onRetry={onRetryReceipt}
          revealing={dailyCardRevealing}
          onReveal={onReveal}
        />

        <div className="hint-home-sections">
          {/* Sharing and save status belong to the reading they describe, not the header. */}
          <ReferenceHero
            report={report}
            revealed={dailyCardRevealed}
            revealing={dailyCardRevealing}
            receiptReady={dailyReceiptReady}
            onReveal={onReveal}
            statusMessage={receiptStatusMessage}
            onRetry={onRetryReceipt}
          />
          <ReferenceEnergyPanel report={report} receiptReady={dailyReceiptReady} revealed={dailyCardRevealed} unavailable={receiptUnavailable} />
          <ReferenceSpaces cards={roomShortcuts} />
        </div>
      </div>
      <ReferenceDailyRevealOverlay
        open={dailyRevealOverlayOpen}
        fresh={dailyRevealFresh}
        revealing={dailyCardRevealing}
        report={report}
        checkInCredits={dailyCheckInCredits}
        onClose={onCloseRevealOverlay}
        onCardRevealed={onCardRevealed}
        onRevealFeedback={onRevealFeedback}
      />
    </div>
    </div>
  );
}

export function HomeDashboard() {
  const currentDay = useDailyTarotDay();
  const { language, t } = useLanguage();
  const { profile } = useProfile();
  const initialDailySignalComplete = useMemo(
    () => hasCompletedDailySignalIntro(getAnonId(), getLocalDateString()),
    [],
  );
  const [birthProfile, setBirthProfile] = useState(() => readBirthProfile());
  const [dailyCardRevealed, setDailyCardRevealed] = useState(initialDailySignalComplete);
  const [dailyCardRevealing, setDailyCardRevealing] = useState(false);
  const [dailyRevealOverlayOpen, setDailyRevealOverlayOpen] = useState(false);
  const [dailyRevealFresh, setDailyRevealFresh] = useState(false);
  const [showReminder, setShowReminder] = useState(false);
  const [dailyCheckInCredits, setDailyCheckInCredits] = useState<number | null>(null);
  const [dailyReceipt, setDailyReceipt] = useState<DailyReceipt | null>(null);
  const [dailyReceiptReady, setDailyReceiptReady] = useState(false);
  const [dailyReceiptError, setDailyReceiptError] = useState(false);
  const [receiptAttempt, setReceiptAttempt] = useState(0);
  const retryPending = useRef(false);
  const [dailyRevealError, setDailyRevealError] = useState(false);
  const revealGeneration = useRef(0);
  const revealInFlight = useRef(false);
  const feedback = useTodayFeedbackScope();
  const revealFeedback = useRef<{ generation: number; epoch: number; delivered: boolean } | null>(null);
  const activeBirthDetails = profile?.birthDate || birthProfile
    ? {
        birthDate: profile?.birthDate ?? birthProfile?.birthDate,
        birthTime: profile?.birthTime ?? birthProfile?.birthTime,
        birthPlace: profile?.birthPlace ?? birthProfile?.birthPlace,
        latitude: birthProfile?.latitude,
        longitude: birthProfile?.longitude,
        timezoneOffset: birthProfile?.timezoneOffset,
      }
    : null;
  const dailyHistory = useMemo(
    () => listLocalDailyReadingMemory().slice(0, 30),
    [dailyCardRevealed, dailyReceipt?.dailyKey],
  );
  const report = useMemo(
    () => {
      const baseReport = getDailyReport({
        anonId: getAnonId(),
        date: parseServerDailyKey(currentDay),
        language,
        birthDetails: activeBirthDetails ?? undefined,
        dailyHistory,
      });
      if (!dailyReceipt?.assignedCardId || dailyReceipt.dailyKey !== currentDay) return baseReport;
      return {
        ...baseReport,
        card: withDailyCardIdentity(baseReport.card, dailyReceipt.assignedCardId, language),
      };
    },
    [
      activeBirthDetails?.birthDate,
      activeBirthDetails?.birthPlace,
      activeBirthDetails?.birthTime,
      activeBirthDetails?.latitude,
      activeBirthDetails?.longitude,
      activeBirthDetails?.timezoneOffset,
      dailyHistory,
      dailyReceipt?.assignedCardId,
      dailyReceipt?.dailyKey,
      currentDay,
      language,
    ],
  );

  useEffect(() => {
    const cached = getCachedDailyReceipt("daily-card", { dailyKey: currentDay }) ?? getSavedOpenedDailyReceipt("daily-card", { dailyKey: currentDay });
    setDailyReceipt(cached);
    setDailyReceiptReady(Boolean(cached?.openedAt));
    setDailyCardRevealed(Boolean(cached?.openedAt));
    setDailyReceiptError(false);
    setDailyCardRevealing(false);
    setDailyRevealOverlayOpen(false);
    setDailyRevealError(false);
    setDailyCheckInCredits(null);
    revealInFlight.current = false;
    revealFeedback.current = null;
    const retryRead = retryPending.current;
    retryPending.current = false;
    const stop = watchDailyCard(receipt => {
      const receiptAnonId = receipt.anonId || getAnonId();
      const openedToday = Boolean(receipt.openedAt);
      setDailyReceipt(receipt);
      setDailyCardRevealed(openedToday);
      if (openedToday) markDailySignalIntroComplete(receiptAnonId, receipt.dailyKey);
      setDailyReceiptReady(true);
      setDailyReceiptError(false);
      if (openedToday) setDailyRevealError(false);
    }, () => {
      setDailyReceiptError(true);
      // An unavailable refresh must not hide a letter already opened on this phone.
      setDailyReceiptReady(previous => previous || Boolean(cached?.openedAt));
    }, { dailyKey: currentDay, retryPending: retryRead });
    return () => {
      stop();
      revealGeneration.current++;
    };
  }, [currentDay, receiptAttempt]);

  useEffect(() => subscribeToDailyReceiptFallbacks(() => {
    const cached = getCachedDailyReceipt("daily-card", { dailyKey: currentDay });
    if (cached) {
      setDailyReceipt(cached);
      setDailyCardRevealed(Boolean(cached.openedAt));
      setDailyReceiptReady(true);
      setDailyReceiptError(false);
      if (cached.openedAt) setDailyRevealError(false);
    }
  }), [currentDay]);

  useEffect(() => {
    const syncBirthProfile = () => setBirthProfile(readBirthProfile());
    window.addEventListener("hint.birthProfile.updated", syncBirthProfile);
    window.addEventListener("storage", syncBirthProfile);
    return () => {
      window.removeEventListener("hint.birthProfile.updated", syncBirthProfile);
      window.removeEventListener("storage", syncBirthProfile);
    };
  }, []);

  async function revealDailyCard() {
    if (revealInFlight.current || !dailyReceiptReady) return;
    setDailyRevealError(false);
    if (dailyCardRevealed || dailyReceipt?.openedAt) {
      revealFeedback.current = null;
      feedback.deliver("tap", feedback.capture());
      setDailyRevealFresh(false);
      setDailyCheckInCredits(null);
      setDailyRevealOverlayOpen(true);
      return;
    }
    setDailyRevealFresh(true);
    setDailyCardRevealing(true);
    revealInFlight.current = true;
    const generation = ++revealGeneration.current;
    const epoch = feedback.capture();
    revealFeedback.current = { generation, epoch, delivered: false };
    feedback.deliver("soft", epoch);
    const day = currentDay;
    const owner = getAnonId();
    const alreadyOpened = Boolean(getCachedDailyReceipt("daily-card", { anonId: owner, dailyKey: day })?.openedAt);
    setDailyCheckInCredits(null);
    try {
      const openedReceipt = await openDailyReceipt("daily-card", { dailyKey: day });
      if (generation !== revealGeneration.current) return;
      if (!openedReceipt.openedAt || openedReceipt.anonId !== owner || openedReceipt.dailyKey !== day ||
          openedReceipt.featureType !== "daily-card" || !openedReceipt.assignedCardId) {
        throw new Error("Daily card opening was not confirmed");
      }
      if (!alreadyOpened) recordBetaEvent("daily_open");
      setDailyRevealOverlayOpen(true);
      if (openedReceipt.anonId === owner && openedReceipt.dailyKey === day &&
          openedReceipt.featureType === "daily-card" && openedReceipt.openedAt) {
        try {
          const { awardedCredits } = claimHomeCheckIn(owner, day);
          if (!alreadyOpened && awardedCredits > 0) setDailyCheckInCredits(awardedCredits);
        } catch { /* A day/profile transition must never create a reward for the new context. */ }
      }
      markDailySignalIntroComplete(openedReceipt.anonId || getAnonId(), openedReceipt.dailyKey);
      setDailyReceipt(openedReceipt);
      setDailyCardRevealed(true);
      const openedCard = openedReceipt.assignedCardId
        ? withDailyCardIdentity(report.card, openedReceipt.assignedCardId, language)
        : report.card;
      if (!openedReceipt.historyExcluded) saveLocalDailyReading(
        openedCard,
        openedReceipt.dailyKey ? parseServerDailyKey(openedReceipt.dailyKey) : new Date(),
      );
    } catch {
      if (generation !== revealGeneration.current) return;
      revealFeedback.current = null;
      feedback.deliver("warning", epoch);
      setDailyRevealError(true);
      setDailyRevealOverlayOpen(false);
      // Retry the current phone date without drawing a fallback card.
      void getOrCreateDailyReceipt("daily-card").catch(() => {});
    } finally {
      if (generation === revealGeneration.current) {
        setDailyCardRevealing(false);
        revealInFlight.current = false;
      }
    }
  }

  function completeSignalIntro() {
    markDailySignalIntroComplete(dailyReceipt?.anonId || getAnonId(), dailyReceipt?.dailyKey ?? getLocalDateString());
  }

  function closeDailyRevealOverlay() {
    if (dailyRevealFresh && dailyReceipt?.openedAt && dailyReceipt.dailyKey === currentDay &&
        claimReminderOffer(dailyReceipt.anonId)) setShowReminder(true);
    revealFeedback.current = null;
    completeSignalIntro();
    setDailyCheckInCredits(null);
    setDailyRevealOverlayOpen(false);
  }

  function markDailyCardRevealed() {
    completeSignalIntro();
    setDailyCardRevealed(true);
  }

  function announceDailyReveal() {
    const cue = revealFeedback.current;
    if (!cue || cue.delivered || cue.generation !== revealGeneration.current || !dailyRevealOverlayOpen ||
        !dailyRevealFresh || dailyCardRevealing || !dailyReceipt?.openedAt || dailyReceipt.dailyKey !== currentDay) return;
    cue.delivered = true;
    feedback.deliver("reveal", cue.epoch);
  }

  const receiptUnavailable = dailyReceiptError && !dailyReceipt?.openedAt;
  const receiptReady = dailyReceiptReady && dailyReceipt?.dailyKey === currentDay && !receiptUnavailable;

  const roomShortcuts: RoomShortcutData[] = [
    {
      title: "Tarot Room",
      body: "Questions & spreads",
      href: "/app/tarot",
      icon: Sparkles,
      color: "#9b82b7",
      tint: "linear-gradient(145deg, rgba(205,188,222,0.46), rgba(169,136,198,0.26))",
    },
    {
      title: "Astrology",
      body: "Your chart & transits",
      href: "/app/astrology",
      icon: Moon,
      color: "#c99b82",
      tint: "linear-gradient(145deg, rgba(237,203,185,0.46), rgba(218,157,126,0.22))",
    },
    {
      title: "Collection",
      body: "Saved cards & readings",
      href: "/app/collection",
      icon: Library,
      color: "#bd985a",
      tint: "linear-gradient(145deg, rgba(237,213,163,0.48), rgba(215,175,102,0.20))",
    },
    {
      title: "Personalities",
      body: "Types & patterns",
      href: "/app/personalities",
      icon: UsersRound,
      color: "#759c91",
      tint: "linear-gradient(145deg, rgba(198,224,215,0.48), rgba(133,181,166,0.20))",
    },
  ].filter(room => !roomClosed(room.href));

  return (
    <div className="flex h-full min-h-0 flex-col">
    <div className="min-h-0 flex-1">
    <ReferenceHomePage
      report={report}
      roomShortcuts={roomShortcuts}
      dailyReceipt={dailyReceipt}
      dailyCardRevealed={dailyCardRevealed && dailyReceipt?.dailyKey === currentDay}
      dailyCardRevealing={dailyCardRevealing}
      dailyReceiptReady={receiptReady}
      receiptUnavailable={receiptUnavailable}
      receiptStatusMessage={dailyRevealError ? t("home.revealFailed") : dailyReceiptError || dailyReceipt?.displayOnly ? t(dailyReceipt?.openedAt ? "home.savedOffline" : "home.receiptUnavailable") : dailyReceipt?.openedAt && dailyReceipt.syncStatus !== "synced"
        ? t(dailyReceipt.persistence === "memory" ? "quality.cardMemory" : dailyReceipt.syncStatus === "conflict" ? "quality.cardConflict" : "quality.cardPending")
        : undefined}
      onRetryReceipt={!receiptReady || dailyReceiptError || dailyReceipt?.displayOnly ? () => {
        const failure = getDeviceSessionFailure();
        if (failure === "invite" || failure === "inviteFull") {
          window.dispatchEvent(new Event("hint:show-invite"));
          return;
        }
        retryPending.current = !receiptReady && !dailyReceiptError;
        setReceiptAttempt(attempt => attempt + 1);
      } : undefined}
      dailyRevealOverlayOpen={dailyRevealOverlayOpen}
      dailyRevealFresh={dailyRevealFresh}
      dailyCheckInCredits={dailyCheckInCredits}
      onReveal={revealDailyCard}
      onCloseRevealOverlay={closeDailyRevealOverlay}
      onCardRevealed={markDailyCardRevealed}
      onRevealFeedback={announceDailyReveal}
    />
    {showReminder && <DailyReminderSheet onClose={() => setShowReminder(false)} />}
    </div>
    </div>
  );
}
