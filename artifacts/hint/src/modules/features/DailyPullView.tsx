import { dailyNoteMessages, dailyNoteRestriction, type NoteRestriction } from "./dailyNoteAvailability";
import { wasDailyHistoryCleared } from "../../lib/clearHistory";
import { useReadingDays } from "../../lib/useReadingDays";
import { LocalizedText, translateText } from "../../lib/LocalizedText";
import { useDailyTarotDay } from "../../lib/useDailyTarotDay";
import { dailyReadRecovery, watchDailyCard } from "../../lib/dailyRestore";
import { getCachedDailyReceipt, getSavedOpenedDailyReceipt, subscribeToDailyReceiptFallbacks } from "../../lib/dailyReceipts";
import { getDailyPullById } from "../home/data/dailyPulls";
import { withDailyCardIdentity } from "../home/data/dailyCardSync";
import { listLocalDailyReadings, saveLocalDailyReading } from "../readings/localDailyReadings";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { ACCENT, GLASS } from "../hold/atmosphere";
import { AppScreen, SectionLabel } from "../../components/app/AppChrome";
import { RoomCompanion } from "../../components/mascot/RoomCompanion";
import { DailyReportCard } from "../home/components/DailyReportCard";
import { getSyncedDailyCard } from "../home/data/dailyCardSync";
import { getDailyReport, getDailySignals, type DailySignalOptions } from "../home/data/dailyReport";
import {
  useGetOrCreateDailyPull,
  useUpdateDailyPull,
} from "@workspace/api-client-react";
import type { DailyPullResult } from "@workspace/api-client-react";
import type { DailyScore, DailyScoreKey } from "../home/types/home.types";
import { assertCurrentIdentity, getAnonId, getLocalDateString } from "../../lib/identity";
import { useLanguage } from "../../lib/i18n";
import { useProfile } from "../../lib/useProfile";
import { readBirthProfile } from "../../lib/astro/userBirthProfile";
import {
  listLocalDailyReadingMemory,
  subscribeToLocalDailyReadings,
} from "../readings/localDailyReadings";

import { readTextDraft, writeTextDraft, clearTextDraft, textDraftKey, type TextDraft } from "../../lib/textDraft";

const OPTION_WINDOW = [-2, -1, 0, 1, 2] as const;
const IOS_WEEK = [-3, ...OPTION_WINDOW, 3] as const;
const PERIODS = [
  { key: "day", labelKey: "dailyPull.period.day" },
  { key: "week", labelKey: "dailyPull.period.week" },
  { key: "month", labelKey: "dailyPull.period.month" },
  { key: "year", labelKey: "dailyPull.period.year" },
] as const;
const SCORE_ORDER: DailyScoreKey[] = ["love", "wealth", "career", "study", "people"];

type PeriodMode = (typeof PERIODS)[number]["key"];
type BrowsedPeriods = Partial<Record<PeriodMode, Date>>;
type Translate = (key: string) => string;

function startOfLocalDay(date = new Date()): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addLocalDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function addLocalMonths(date: Date, months: number): Date {
  return new Date(date.getFullYear(), date.getMonth() + months, 1);
}

function addLocalYears(date: Date, years: number): Date {
  return new Date(date.getFullYear() + years, 0, 1);
}

function startOfWeek(date: Date): Date {
  const day = date.getDay();
  const mondayOffset = day === 0 ? -6 : 1 - day;
  return addLocalDays(startOfLocalDay(date), mondayOffset);
}

function startOfPeriod(period: PeriodMode, date: Date): Date {
  const day = startOfLocalDay(date);
  if (period === "week") return startOfWeek(day);
  if (period === "month") return new Date(day.getFullYear(), day.getMonth(), 1);
  if (period === "year") return new Date(day.getFullYear(), 0, 1);
  return day;
}

function endOfPeriod(period: PeriodMode, date: Date): Date {
  const start = startOfPeriod(period, date);
  if (period === "week") return addLocalDays(start, 6);
  if (period === "month") return new Date(start.getFullYear(), start.getMonth() + 1, 0);
  if (period === "year") return new Date(start.getFullYear(), 11, 31);
  return start;
}

function getPeriodAnchor(period: PeriodMode, today: Date, offset: number): Date {
  if (period === "week") return addLocalDays(today, offset * 7);
  if (period === "month") return addLocalMonths(today, offset);
  if (period === "year") return addLocalYears(today, offset);
  return addLocalDays(today, offset);
}

function daysBetween(date: Date, base: Date): number {
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.round((startOfLocalDay(date).getTime() - startOfLocalDay(base).getTime()) / msPerDay);
}

function offsetForPeriod(period: PeriodMode, date: Date, today: Date): number {
  if (period === "week") {
    return Math.round(daysBetween(startOfWeek(date), startOfWeek(today)) / 7);
  }
  if (period === "month") {
    return (date.getFullYear() - today.getFullYear()) * 12 + (date.getMonth() - today.getMonth());
  }
  if (period === "year") {
    return date.getFullYear() - today.getFullYear();
  }
  return daysBetween(date, today);
}

function datesInPeriod(period: PeriodMode, anchor: Date): Date[] {
  const start = startOfPeriod(period, anchor);
  const end = endOfPeriod(period, anchor);

  const dates: Date[] = [];
  for (let cursor = start; cursor <= end; cursor = addLocalDays(cursor, 1)) {
    dates.push(cursor);
  }
  return dates;
}

function withCount(template: string, count: number): string {
  return template.replace("{count}", String(count));
}

function formatDayLabel(date: Date, offset: number, t: Translate): string {
  if (offset === 0) return t("dailyPull.relative.today");
  if (offset === -1) return t("dailyPull.relative.yesterday");
  if (offset === 1) return t("dailyPull.relative.tomorrow");

  return date.toLocaleDateString(document.documentElement.lang || "en", { weekday: "short" });
}

function formatShortDate(date: Date): string {
  return date.toLocaleDateString(document.documentElement.lang || "en", { month: "short", day: "numeric" });
}

function sameLocalDay(a: Date, b: Date): boolean {
  return getLocalDateString(a) === getLocalDateString(b);
}

function formatPeriodRange(period: PeriodMode, anchor: Date): string {
  const start = startOfPeriod(period, anchor);
  const end = endOfPeriod(period, anchor);

  if (period === "day") {
    return start.toLocaleDateString(document.documentElement.lang || "en", {
      weekday: "long",
      month: "short",
      day: "numeric",
    });
  }

  if (period === "month") {
    return start.toLocaleDateString(document.documentElement.lang || "en", { month: "long", year: "numeric" });
  }

  if (period === "year") {
    return String(start.getFullYear());
  }

  return `${formatShortDate(start)} - ${formatShortDate(end)}`;
}

function formatPeriodButtonLabel(period: PeriodMode, offset: number, anchor: Date, t: Translate): string {
  if (period === "day") return formatDayLabel(anchor, offset, t);
  if (period === "week") {
    if (offset === 0) return t("dailyPull.relative.thisWeek");
    if (offset === -1) return t("dailyPull.relative.lastWeek");
    if (offset === 1) return t("dailyPull.relative.nextWeek");
    return offset < 0
      ? withCount(t("dailyPull.relative.weeksAgo"), Math.abs(offset))
      : withCount(t("dailyPull.relative.inWeeks"), offset);
  }
  if (period === "month") {
    if (offset === 0) return t("dailyPull.relative.thisMonth");
    if (offset === -1) return t("dailyPull.relative.lastMonth");
    if (offset === 1) return t("dailyPull.relative.nextMonth");
    return anchor.toLocaleDateString(document.documentElement.lang || "en", { month: "short" });
  }
  if (offset === 0) return t("dailyPull.relative.thisYear");
  if (offset === -1) return t("dailyPull.relative.lastYear");
  if (offset === 1) return t("dailyPull.relative.nextYear");
  return offset < 0
    ? withCount(t("dailyPull.relative.yearsAgo"), Math.abs(offset))
    : withCount(t("dailyPull.relative.inYears"), offset);
}

function periodTitle(period: PeriodMode, t: Translate): string {
  if (period === "week") return t("dailyPull.score.weekly");
  if (period === "month") return t("dailyPull.score.monthly");
  if (period === "year") return t("dailyPull.score.yearly");
  return t("dailyPull.score.daily");
}

function periodBadgeKey(period: PeriodMode): string {
  if (period === "week") return "dailyPull.badge.weekly";
  if (period === "month") return "dailyPull.badge.monthly";
  if (period === "year") return "dailyPull.badge.yearly";
  return "dailyPull.badge.daily";
}

type DailySignals = ReturnType<typeof getDailySignals>;

type PeriodSummary = {
  period: PeriodMode;
  rangeLabel: string;
  overallScore: number;
  scores: DailyScore[];
  strongest: DailyScore;
  bestDay: DailySignals;
  sampleCount: number;
  suggestion: string;
  avoid: string;
};

function averageScores(reports: DailySignals[]): DailyScore[] {
  return SCORE_ORDER.map((key) => {
    const first = reports[0]!.scores.find((score) => score.key === key)!;
    const average = Math.round(
      reports.reduce((total, report) => {
        const score = report.scores.find((item) => item.key === key);
        return total + (score?.score ?? 0);
      }, 0) / reports.length,
    );
    return { ...first, score: average };
  });
}

function buildPeriodSummary({
  period,
  anchor,
  language,
  birthDetails,
  openedDays,
}: {
  period: PeriodMode;
  anchor: Date;
  openedDays: Set<string>;
} & Pick<DailySignalOptions, "language" | "birthDetails">): PeriodSummary | number {
  const dates = datesInPeriod(period, anchor).filter(date => openedDays.has(getLocalDateString(date)));
  if (dates.length < 3) return dates.length;

  const anonId = getAnonId();
  const reports = dates.map(date => getDailySignals({ anonId, date, language, birthDetails }));
  const scores = averageScores(reports);
  const overallScore = Math.round(
    reports.reduce((total, report) => total + report.overallScore, 0) / reports.length,
  );
  const strongest = scores.reduce((best, score) => (score.score > best.score ? score : best), scores[0]!);
  const bestDay = reports.reduce((best, report) =>
    report.overallScore > best.overallScore ? report : best,
  );
  const middleReport = reports[Math.floor(reports.length / 2)] ?? reports[0]!;

  return {
    period,
    rangeLabel: formatPeriodRange(period, anchor),
    overallScore,
    scores,
    strongest,
    bestDay,
    sampleCount: dates.length,
    suggestion: middleReport.suggestion,
    avoid: middleReport.avoid,
  };
}

function PeriodScoreBar({ score }: { score: DailyScore }) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-3">
        <span className="font-sans text-[12px] leading-[1.4]" style={{ color: GLASS.muted }}>
          {score.label}
        </span>
        <span className="font-serif text-[17px] leading-[1.3] tabular-nums" style={{ color: GLASS.text }}>
          {score.score}
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full" style={{ background: "color-mix(in srgb, var(--hint-border) 54%, transparent)" }}>
        <div
          className="h-full rounded-full transition-[width] duration-500 ease-out"
          style={{
            width: `${score.score}%`,
            background: `linear-gradient(90deg, ${score.tone}, rgba(255,255,255,0.74))`,
          }}
        />
      </div>
    </div>
  );
}

function PeriodSummaryCard({ summary }: { summary: PeriodSummary | number }) {
  const { t } = useLanguage();

  if (typeof summary === "number") {
    const line = summary === 0
      ? t("dailyPull.noLetters")
      : withCount(t(summary === 1 ? "dailyPull.oneLetter" : "dailyPull.lettersOpened"), summary);
    return <p role="status" className="hint-period-status text-center font-serif text-xl" style={{ color: GLASS.text }}>{line}</p>;
  }

  return (
    <section className="hint-period-summary grid gap-6">
      <div className="grid gap-5">
        <div>
          <p
            className="font-sans text-[12px] leading-[1.4] uppercase tracking-[0.22em]"
            style={{ color: ACCENT.aqua }}
          >
            {summary.rangeLabel}
          </p>
          <h2 className="mt-2 font-serif text-[28px] leading-[1.15] sm:text-[30px]" style={{ color: GLASS.text }}>
            {periodTitle(summary.period, t)}
          </h2>
          <div className="mt-3 flex items-end gap-2">
            <span
              className="font-serif text-[54px] leading-[0.82] tabular-nums sm:text-[64px]"
              style={{
                color: "var(--hint-score-ink)",
                textShadow: "var(--hint-score-shadow)",
              }}
            >
              {summary.overallScore}
            </span>
            <span className="pb-1.5 font-serif text-[16px]" style={{ color: "var(--hint-score-ink)" }}>
              {t("dailyPull.symbolicScore")}
            </span>
          </div>
          <p className="mt-4 max-w-md font-sans text-[15px] leading-[1.6]" style={{ color: GLASS.muted }}>
            {t("dailyPull.periodMethod")}
          </p>
        </div>

        <div className="grid gap-4 min-[390px]:grid-cols-2 min-[390px]:gap-x-5">
          {summary.scores.map((score) => (
            <PeriodScoreBar key={score.key} score={score} />
          ))}
        </div>
      </div>

      <div className="hint-period-highlights grid grid-cols-3 gap-3">
        <div className="min-w-0">
          <p className="font-sans text-[12px] leading-[1.4] uppercase tracking-[0.18em]" style={{ color: GLASS.faint }}>
            {t("dailyPull.strongest")}
          </p>
          <p className="mt-2 font-serif text-[16px] leading-[1.4]" style={{ color: GLASS.text }}>
            {summary.strongest.label} · {summary.strongest.score}
          </p>
        </div>
        <div className="min-w-0">
          <p className="font-sans text-[12px] leading-[1.4] uppercase tracking-[0.18em]" style={{ color: GLASS.faint }}>
            {t("dailyPull.bestDay")}
          </p>
          <p className="mt-2 font-serif text-[16px] leading-[1.4]" style={{ color: GLASS.text }}>
            {formatShortDate(new Date(`${summary.bestDay.date}T00:00:00`))} · {summary.bestDay.overallScore}
          </p>
        </div>
        <div className="min-w-0">
          <p className="font-sans text-[12px] leading-[1.4] uppercase tracking-[0.18em]" style={{ color: GLASS.faint }}>
            {t("dailyPull.daysRead")}
          </p>
          <p className="mt-2 font-serif text-[16px] leading-[1.4]" style={{ color: GLASS.text }}>
            {summary.sampleCount}
          </p>
        </div>
      </div>

      <div className="grid gap-5 min-[390px]:grid-cols-2">
        <div>
          <p className="hint-advice-heading font-sans text-[12px] leading-[1.4] uppercase tracking-[0.2em]" style={{ color: GLASS.faint }}>
            {t("daily.suggest")}
          </p>
          <p className="mt-2 font-serif text-[15px] leading-[1.6]" style={{ color: GLASS.text }}>
            {summary.suggestion}
          </p>
        </div>
        <div>
          <p className="hint-advice-heading font-sans text-[12px] leading-[1.4] uppercase tracking-[0.2em]" style={{ color: GLASS.faint }}>
            {t("daily.avoid")}
          </p>
          <p className="mt-2 font-serif text-[15px] leading-[1.6]" style={{ color: GLASS.text }}>
            {summary.avoid}
          </p>
        </div>
      </div>
    </section>
  );
}

const calendarCopy = {
  en: ["Back to today", "Saved daily card", "This card hasn’t arrived yet."],
  zh: ["回到今天", "已保存的每日牌", "这一天的牌还未送达。"],
  es: ["Volver a hoy", "Carta diaria guardada", "Esta carta aún no ha llegado."],
  ja: ["今日に戻る", "保存済みのデイリーカード", "この日のカードはまだ届いていません。"],
  ko: ["오늘로 돌아가기", "저장된 오늘의 카드", "이날의 카드는 아직 도착하지 않았어요."],
} as const;

function calendarCells(cursor: Date): Date[] {
  const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
  const start = startOfWeek(first);
  return Array.from({ length: 42 }, (_, index) => addLocalDays(start, index));
}

function weekDayLabels(): string[] {
  const base = new Date(2026, 5, 15);
  return Array.from({ length: 7 }, (_, index) =>
    addLocalDays(base, index).toLocaleDateString(document.documentElement.lang || "en", { weekday: "short" }),
  );
}

function CalendarJumpMenu({
  savedDays,
  selectedDate,
  currentPeriod,
  today,
  onSelect,
  onClose,
}: {
  savedDays: Set<string>;
  selectedDate: Date;
  currentPeriod: PeriodMode;
  today: Date;
  onSelect: (date: Date, mode: PeriodMode) => void;
  onClose: () => void;
}) {
  const { language, t } = useLanguage();
  const panel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    panel.current?.querySelector<HTMLButtonElement>("[data-selected-date]")?.focus({ preventScroll: true });
  }, []);
  const [mode, setMode] = useState<PeriodMode>(currentPeriod);
  const [cursor, setCursor] = useState(() => new Date(selectedDate));
  const cells = useMemo(() => calendarCells(cursor), [cursor]);
  const monthNames = useMemo(
    () => Array.from({ length: 12 }, (_, month) => new Date(cursor.getFullYear(), month, 1)),
    [cursor],
  );
  const yearStart = Math.floor(cursor.getFullYear() / 12) * 12;
  const years = useMemo(
    () => Array.from({ length: 12 }, (_, index) => yearStart + index),
    [yearStart],
  );
  const selectedWeekKey = getLocalDateString(startOfWeek(selectedDate));

  function shiftCursor(delta: number) {
    if (mode === "year") {
      setCursor((date) => new Date(date.getFullYear() + delta * 12, date.getMonth(), 1));
      return;
    }
    if (mode === "month") {
      setCursor((date) => new Date(date.getFullYear() + delta, date.getMonth(), 1));
      return;
    }
    setCursor((date) => new Date(date.getFullYear(), date.getMonth() + delta, 1));
  }

  return (
    <div
      ref={panel}
      id="daily-calendar"
      role="dialog"
      aria-label={t("dailyPull.calendarTitle")}
      onKeyDown={event => {
        if (event.key === "Escape") { event.stopPropagation(); onClose(); }
      }}
      data-testid="daily-calendar-jump-menu"
      className="hint-liquid-panel rounded-[28px] p-2"
      style={{
        position: "absolute",
        // Centred under the date row: on phones wider than the panel it used to hug the left edge.
        left: 0,
        right: 0,
        marginInline: "auto",
        top: "2.75rem",
        zIndex: 40,
        width: "100%",
        maxWidth: 360,
        maxHeight: "min(72dvh, 560px)",
        overflowY: "auto",
        overscrollBehavior: "contain",
        borderColor: "color-mix(in srgb, var(--hint-rose) 24%, var(--hint-border))",
      }}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => shiftCursor(-1)}
          className="grid size-11 shrink-0 place-items-center rounded-full border"
          style={{ color: GLASS.text, background: "var(--hint-input-bg)", borderColor: GLASS.border }}
          aria-label={t("common.previous")}
        >
          <ChevronLeft size={17} />
        </button>
        <div className="min-w-0 text-center">
          <p className="font-serif text-[20px] leading-none" style={{ color: GLASS.text }}>
            {mode === "year"
              ? `${years[0]} - ${years[years.length - 1]}`
              : cursor.toLocaleDateString(document.documentElement.lang || "en", { month: "long", year: "numeric" })}
          </p>
          <p className="mt-1 font-sans text-[9px] font-black uppercase tracking-[0.16em]" style={{ color: GLASS.faint }}><LocalizedText text={" Calendar jump "} /></p>
        </div>
        <button
          type="button"
          onClick={() => shiftCursor(1)}
          className="grid size-11 shrink-0 place-items-center rounded-full border"
          style={{ color: GLASS.text, background: "var(--hint-input-bg)", borderColor: GLASS.border }}
          aria-label={t("common.next")}
        >
          <ChevronRight size={17} />
        </button>
      </div>

      <div className="mb-3 flex flex-wrap gap-1 rounded-[22px] border p-1" style={{ borderColor: GLASS.border, background: "color-mix(in srgb, var(--hint-surface-soft) 74%, transparent)" }}>
        {PERIODS.map((item) => {
          const selected = mode === item.key;
          return (
            <button
              key={item.key}
              type="button"
              aria-pressed={selected}
              onClick={() => setMode(item.key)}
              className="min-h-11 min-w-max max-w-full flex-[1_1_5em] rounded-full px-2 font-sans text-[10px] font-black uppercase tracking-[0.08em]"
              style={{
                color: selected ? "var(--hint-special-action-text)" : GLASS.muted,
                background: selected ? "var(--hint-special-action-bg)" : "transparent",
                boxShadow: selected ? "inset 0 1px 0 rgba(255,255,255,0.46)" : "none",
              }}
            >
              {t(item.labelKey)}
            </button>
          );
        })}
      </div>

      {(mode === "day" || mode === "week") && (
        <>
          <div className="mb-1 grid grid-cols-7">
            {weekDayLabels().map((day) => (
              <span key={day} data-weekday className="text-center font-sans text-[11px] font-black uppercase" style={{ color: GLASS.faint }}>
                {day}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {cells.map((date) => {
              const key = getLocalDateString(date);
              const saved = savedDays.has(key);
              const inMonth = date.getMonth() === cursor.getMonth();
              const isSelected = sameLocalDay(date, selectedDate);
              const isSameWeek = getLocalDateString(startOfWeek(date)) === selectedWeekKey;
              const selected = mode === "week" ? isSameWeek : isSelected;
              return (
                <button
                  key={key}
                  data-selected-date={isSelected || undefined}
                  data-saved-day={saved ? key : undefined}
                  aria-current={sameLocalDay(date, today) ? "date" : undefined}
                  aria-pressed={selected}
                  aria-label={date.toLocaleDateString(language, { dateStyle: "full" })}
                  aria-describedby={saved ? "daily-saved-label" : undefined}
                  type="button"
                  onClick={() => onSelect(date, mode)}
                  className="relative min-h-11 rounded-[13px] font-sans text-[13px] tabular-nums transition active:scale-[0.96]"
                  style={{
                    color: selected ? "var(--hint-special-action-text)" : inMonth ? GLASS.text : GLASS.faint,
                    background: selected
                      ? "var(--hint-special-action-bg)"
                      : sameLocalDay(date, today)
                        ? "color-mix(in srgb, var(--hint-rose) 12%, var(--hint-surface-soft))"
                        : "transparent",
                    border: selected ? "1px solid color-mix(in srgb, var(--hint-rose) 30%, var(--hint-border))" : "1px solid transparent",
                  }}
                >
                  {date.getDate()}
                  {saved && <span aria-hidden className="absolute bottom-1 left-1/2 size-1.5 -translate-x-1/2 rounded-full bg-current" />}
                </button>
              );
            })}
          </div>
          {cells.some(date => savedDays.has(getLocalDateString(date))) && (
            <p className="mt-2 flex items-center justify-center gap-2 text-xs" style={{ color: GLASS.text }}>
              <span aria-hidden className="size-1.5 rounded-full bg-current" /><span id="daily-saved-label">{calendarCopy[language][1]}</span>
            </p>
          )}
        </>
      )}

      {mode === "month" && (
        <div className="grid grid-cols-3 gap-1.5">
          {monthNames.map((date) => {
            const selected = selectedDate.getFullYear() === date.getFullYear() && selectedDate.getMonth() === date.getMonth();
            return (
              <button
                key={date.getMonth()}
                type="button"
                data-selected-date={selected || undefined}
                aria-pressed={selected}
                onClick={() => onSelect(date, "month")}
                className="min-h-11 rounded-[16px] px-2 font-serif text-[13px] transition active:scale-[0.96]"
                style={{
                  color: selected ? "var(--hint-special-action-text)" : GLASS.text,
                  background: selected ? "var(--hint-special-action-bg)" : "color-mix(in srgb, var(--hint-surface-soft) 64%, transparent)",
                  border: `1px solid ${selected ? "color-mix(in srgb, var(--hint-rose) 30%, var(--hint-border))" : GLASS.border}`,
                }}
              >
                {date.toLocaleDateString(document.documentElement.lang || "en", { month: "short" })}
              </button>
            );
          })}
        </div>
      )}

      {mode === "year" && (
        <div className="grid grid-cols-3 gap-1.5">
          {years.map((year) => {
            const selected = selectedDate.getFullYear() === year;
            return (
              <button
                key={year}
                type="button"
                data-selected-date={selected || undefined}
                aria-pressed={selected}
                onClick={() => onSelect(new Date(year, 0, 1), "year")}
                className="min-h-11 rounded-[16px] px-2 font-serif text-[14px] tabular-nums transition active:scale-[0.96]"
                style={{
                  color: selected ? "var(--hint-special-action-text)" : GLASS.text,
                  background: selected ? "var(--hint-special-action-bg)" : "color-mix(in srgb, var(--hint-surface-soft) 64%, transparent)",
                  border: `1px solid ${selected ? "color-mix(in srgb, var(--hint-rose) 30%, var(--hint-border))" : GLASS.border}`,
                }}
              >
                {year}
              </button>
            );
          })}
        </div>
      )}

      <button
        type="button"
        onClick={onClose}
        className="hint-ghost-button mt-3 min-h-11 w-full rounded-full font-sans text-[11px] font-black uppercase tracking-[0.12em]"
      ><LocalizedText text={" Close "} /></button>
    </div>
  );
}

function DayDateStrip({ options, selectedOffset, onSelect }: {
  options: Array<{ offset: number; date: Date; key: string; label: string; detail: string; day: string }>;
  selectedOffset: number;
  onSelect: (offset: number) => void;
}) {
  const { language } = useLanguage();
  const stripRef = useRef<HTMLDivElement>(null);
  const selectedButtonRef = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    const strip = stripRef.current;
    if (!strip) return;
    const centerSelection = () => {
      const button = selectedButtonRef.current;
      if (button) strip.scrollLeft = button.offsetLeft - (strip.clientWidth - button.offsetWidth) / 2;
    };
    centerSelection();
    if (document.documentElement.dataset.hintPlatform !== "ios" || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(centerSelection);
    observer.observe(strip);
    return () => observer.disconnect();
  }, [selectedOffset]);

  return (
    <div
      ref={stripRef}
      role="group"
      aria-label={translateText("Choose a date", language)}
      data-testid="daily-date-strip"
      className="relative flex min-w-0 gap-2 overflow-x-auto overscroll-x-contain py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      style={{ WebkitOverflowScrolling: "touch", touchAction: "pan-x pan-y", overflowAnchor: "none" }}
    >
      {options.map(({ offset, date, key, label, detail, day }) => {
        const selected = selectedOffset === offset;
        return (
          <button
            key={key}
            ref={selected ? selectedButtonRef : undefined}
            type="button"
            onClick={() => onSelect(offset)}
            aria-pressed={selected}
            aria-current={offset === 0 ? "date" : undefined}
            aria-label={date.toLocaleDateString(language, { weekday: "long", month: "long", day: "numeric", year: "numeric" })}
            data-date={getLocalDateString(date)}
            data-distance={Math.abs(offset - selectedOffset)}
            className="hint-tap-sparkle min-h-[60px] w-[72px] shrink-0 rounded-[14px] border px-1.5 py-2 text-left transition active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-3px]"
            style={{
              background: selected ? "var(--hint-special-action-bg)" : "transparent",
              borderColor: selected ? "var(--hint-special-action-border)" : "transparent",
              color: selected ? "var(--hint-special-action-text)" : "var(--hint-text)",
            }}
          >
            <span className="block truncate font-sans text-[9px] leading-[1.4] font-black uppercase tracking-normal" style={{ color: selected ? "var(--hint-special-action-text)" : "var(--hint-faint)" }}>
              {label}
            </span>
            <span className="mt-1 block font-serif text-[24px] leading-[1.1] tabular-nums">
              {day}
            </span>
            <span className="mt-1 block truncate font-sans text-[9px] leading-[1.4] font-semibold" style={{ color: selected ? "color-mix(in srgb, var(--hint-special-action-text) 72%, transparent)" : "var(--hint-faint)" }}>
              {detail}
            </span>
          </button>
        );
      })}
    </div>
  );
}

type NoteResult = TextDraft | NoteRestriction | null;

type NoteSave = {
  revision: string;
  next?: TextDraft;
  done: Promise<NoteResult>;
};

// Daily can unmount while a write is pending. Serialize writes by owner and date
// so a returning reader can replace the queued edit before it reaches the server.
const pendingNotes = new Map<string, NoteSave>();

function saveDailyNote(key: string, draft: TextDraft, write: (draft: TextDraft) => Promise<void>) {
  const pending = pendingNotes.get(key);
  if (pending) {
    if (draft.revision !== pending.revision) pending.next = draft;
    return pending;
  }

  async function flush(current: TextDraft): Promise<NoteResult> {
    try {
      for (;;) {
        await write(current);
        clearTextDraft(key, current);
        if (!saving.next) return current;
        current = saving.next;
        saving.revision = current.revision;
        saving.next = undefined;
      }
    } catch (error) {
      return dailyNoteRestriction(error);
    } finally {
      pendingNotes.delete(key);
    }
  }

  const saving: NoteSave = { revision: draft.revision, done: flush(draft) };
  pendingNotes.set(key, saving);
  return saving;
}

// The host can serve its startup page with HTTP 200. Treat it as a failed
// read or save instead of accepting an HTML string as a Daily pull.
// Never queue a date-specific request across an offline period or a day change.
const pullOptions = {
  request: { headers: { Accept: "application/json" }, responseType: "json" },
  mutation: { networkMode: "always", retry: false },
} as const;

function pullDates(today: string, selected: string) {
  return selected === today ? { date: today } : { date: today, historyDate: selected };
}

export function DailyPullView() {
  const drawMutation = useGetOrCreateDailyPull(pullOptions);
  const updateMutation = useUpdateDailyPull(pullOptions);
  const [pull, setPull] = useState<DailyPullResult | null>(null);
  const [note, setNote] = useState("");
  const [savedNote, setSavedNote] = useState("");
  const [noteError, setNoteError] = useState(false);
  const [restriction, setRestriction] = useState<NoteRestriction | null>(null);
  const [retryCheck, setRetryCheck] = useState(0);
  const [draftError, setDraftError] = useState(false);
  const noteDrafts = useRef(new Map<string, TextDraft>());
  const [retryNoteRead, setRetryNoteRead] = useState<(() => void) | null>(null);
  const noteSaveVersions = useRef(new Map<string, number>());
  const noteKey = (date: string) => textDraftKey("daily", getAnonId(), date);
  const [period, setPeriod] = useState<PeriodMode>("day");
  const [browsedPeriods, setBrowsedPeriods] = useState<BrowsedPeriods>({});
  const [chosenDay, setChosenDay] = useState<Date | null>(null);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const calendarButton = useRef<HTMLButtonElement>(null);
  function closeCalendar() {
    setCalendarOpen(false);
    calendarButton.current?.focus({ preventScroll: true });
  }
  const activePullDateRef = useRef("");
  const { language, t } = useLanguage();
  const { profile } = useProfile();
  const { data: serverDays = [] } = useReadingDays();
  const [birthProfile, setBirthProfile] = useState(() => readBirthProfile());
  const [historyVersion, setHistoryVersion] = useState(0);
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
    [historyVersion],
  );
  const currentDay = useDailyTarotDay();
  const today = useMemo(() => startOfLocalDay(new Date(`${currentDay}T12:00:00`)), [currentDay]);
  const [receiptVersion, setReceiptVersion] = useState(0);
  const [receiptCheck, setReceiptCheck] = useState<{ day: string; state: "sealed" | "opened" | "failed" } | null>(null);
  // A browsed date keeps its draft across local midnight.
  const selectedOffset = chosenDay ? daysBetween(chosenDay, today) : 0;
  function selectDay(offset: number) {
    setChosenDay(offset === 0 ? null : addLocalDays(today, offset));
  }
  // Only the current period follows the clock. A browsed week, month or
  // year keeps its calendar dates when the next period starts.
  const browsed = browsedPeriods[period];
  const activeOffset = period === "day" ? selectedOffset : browsed ? offsetForPeriod(period, browsed, today) : 0;
  function selectPeriod(mode: PeriodMode, offset: number) {
    const date = offset === 0 ? undefined : getPeriodAnchor(mode, today, offset);
    setBrowsedPeriods(previous => ({ ...previous, [mode]: date }));
  }
  const selectedDate = useMemo(() => getPeriodAnchor(period, today, activeOffset), [activeOffset, period, today]);
  const selectedDateKey = useMemo(() => getLocalDateString(selectedDate), [selectedDate]);
  const historical = selectedDateKey < currentDay;
  // The general offline message invites the reader to keep typing. Only today
  // can accept an unverified local draft, even if the host responds with HTML.
  const noteRestriction = selectedDateKey > currentDay ? "future"
    : historical && retryNoteRead ? "compatibility"
    : restriction === "compatibility" && !historical ? null : restriction;
  const noteLocked = Boolean(noteRestriction || (historical && pull?.pullDate !== selectedDateKey));
  const todayStatus = selectedDateKey === currentDay && receiptCheck?.day === currentDay ? receiptCheck.state : null;
  const receiptError = todayStatus === "failed";
  const savedDays = useMemo(() => {
    if (!calendarOpen && period === "day") return new Set<string>();
    const owner = getAnonId();
    // The history API returns bare days for Daily and timestamps for Tarot.
    const days = serverDays.filter(day => /^\d{4}-\d{2}-\d{2}$/.test(day));
    for (const reading of listLocalDailyReadings(owner)) {
      if (reading.id.startsWith("daily-") && reading.cardId) days.push(reading.id.slice(6));
    }
    const todayReceipt = getCachedDailyReceipt("daily-card", { dailyKey: currentDay })
      ?? getSavedOpenedDailyReceipt("daily-card", { dailyKey: currentDay });
    if (todayReceipt?.openedAt) days.push(currentDay);
    return new Set(days.filter(day => {
      if (day > currentDay || wasDailyHistoryCleared(owner, day)) return false;
      const receipt = day === currentDay ? todayReceipt : getCachedDailyReceipt("daily-card", { dailyKey: day });
      return !receipt || Boolean(receipt.openedAt && !receipt.historyExcluded);
    }));
  }, [calendarOpen, period, currentDay, serverDays, historyVersion, receiptVersion]);
  const syncedDailyCard = useMemo(
    () => {
      const cached = getCachedDailyReceipt("daily-card", { dailyKey: selectedDateKey }) ?? getSavedOpenedDailyReceipt("daily-card", { dailyKey: selectedDateKey });
      // A delayed note or an old local row cannot override a sealed receipt.
      if (cached && !cached.openedAt) return null;
      if (selectedDateKey !== currentDay) {
        if (selectedDateKey > currentDay || cached?.historyExcluded || wasDailyHistoryCleared(getAnonId(), selectedDateKey)) return null;
        if (pull?.pullDate === selectedDateKey && !pull.isFlipped) return null;
        if (pull?.isFlipped) {
          const serverCard = getSyncedDailyCard(pull, selectedDateKey, language);
          if (serverCard?.cardId === pull.cardId) return serverCard;
        }
        const local = listLocalDailyReadings().find(item => item.id === `daily-${selectedDateKey}`);
        const cardId = cached?.openedAt ? cached.assignedCardId : !cached && (!restriction || restriction === "compatibility") ? local?.cardId : null;
        if (cardId) {
          const saved = getDailyPullById(cardId, language);
          return saved.cardId === cardId ? saved : null;
        }
        return null;
      }
      if (cached?.openedAt && cached.assignedCardId) {
        const base = getDailyReport({ anonId: getAnonId(), date: selectedDate, language }).card;
        return withDailyCardIdentity(base, cached.assignedCardId, language);
      }
      if (todayStatus === "sealed" || pull?.isFlipped !== true) return null;
      return getSyncedDailyCard(pull, selectedDateKey, language);
    },
    [language, pull, selectedDateKey, receiptVersion, currentDay, historyVersion, restriction, todayStatus],
  );
  useEffect(() => subscribeToDailyReceiptFallbacks(() => setReceiptVersion(value => value + 1)), []);
  useEffect(() => {
    if (period !== "day" || selectedDateKey !== currentDay) return;
    const dailyKey = selectedDateKey;
    return watchDailyCard(receipt => {
      if (receipt.dailyKey !== dailyKey) return;
      setReceiptCheck({ day: dailyKey, state: receipt.openedAt ? "opened" : "sealed" });
      // Browsing Daily must not spend today's first reveal or claim its check-in.
      if (!receipt.historyExcluded && receipt.openedAt && receipt.assignedCardId) saveLocalDailyReading(getDailyPullById(receipt.assignedCardId, language), new Date(`${receipt.dailyKey}T12:00:00`));
    }, () => setReceiptCheck({ day: dailyKey, state: "failed" }), { dailyKey });
  }, [selectedDateKey, currentDay, period]);
  const activeLabel = formatPeriodButtonLabel(period, activeOffset, selectedDate, t);
  const activeDetail = formatPeriodRange(period, selectedDate);
  const dayOptions = useMemo(
    () =>
      (document.documentElement.dataset.hintPlatform === "ios" ? IOS_WEEK : OPTION_WINDOW).map((relative) => {
        const offset = selectedOffset + relative;
        const date = addLocalDays(today, offset);
        return {
          offset,
          date,
          key: `${offset}:${getLocalDateString(date)}`,
          label: offset === 0 ? t("dailyPull.relative.today") : date.toLocaleDateString(language, { weekday: "short" }),
          detail: date.toLocaleDateString(language, { month: "short", year: "numeric" }),
          day: date.toLocaleDateString(document.documentElement.lang || "en", { day: "numeric" }),
        };
      }),
    [selectedOffset, t, today, language],
  );
  const periodOptions = useMemo(
    () =>
      OPTION_WINDOW.map((relative) => {
        const offset = activeOffset + relative;
        const date = getPeriodAnchor(period, today, offset);
        return {
          offset,
          date,
          key: `${period}:${offset}:${getLocalDateString(date)}`,
          selected: offset === activeOffset,
          label: formatPeriodButtonLabel(period, offset, date, t),
          detail: formatPeriodRange(period, date),
          shortLabel: period === "week" ? formatShortDate(startOfWeek(date)) : date.toLocaleDateString(language, { month: "short" }),
          shortDetail: period === "week" ? formatShortDate(endOfPeriod(period, date)) : String(date.getFullYear()),
        };
      }),
    [activeOffset, period, t, today, language],
  );
  const periodSummary = useMemo(
    () =>
      period === "day"
        ? null
        : buildPeriodSummary({
            period,
            anchor: selectedDate,
            language,
            birthDetails: activeBirthDetails ?? undefined,
            openedDays: savedDays,
          }),
    [
      activeBirthDetails?.birthDate,
      activeBirthDetails?.birthPlace,
      activeBirthDetails?.birthTime,
      activeBirthDetails?.latitude,
      activeBirthDetails?.longitude,
      activeBirthDetails?.timezoneOffset,
      savedDays,
      language,
      period,
      selectedDate,
    ],
  );

  function watchSave(pullDate: string, draftKey: string, saving: NoteSave) {
    setNoteError(false);
    void saving.done.then(saved => {
      if (typeof saved === "string") {
        if (activePullDateRef.current === pullDate) {
          if (saved === "compatibility" && pullDate === currentDay) setNoteError(true);
          else setRestriction(saved);
        }
        return;
      }
      if (saved) {
        noteSaveVersions.current.set(draftKey, (noteSaveVersions.current.get(draftKey) ?? 0) + 1);
        if (noteDrafts.current.get(pullDate)?.revision === saved.revision) noteDrafts.current.delete(pullDate);
      }
      if (activePullDateRef.current !== pullDate) return;
      setNoteError(!saved);
      if (saved) {
        setSavedNote(saved.text);
        if (!noteDrafts.current.has(pullDate)) setDraftError(false);
      }
    });
  }

  useEffect(() => {
    if (period !== "day") return;
    const pullDate = selectedDateKey;
    const draftKey = noteKey(pullDate);
    const owner = getAnonId();
    activePullDateRef.current = pullDate;
    setPull(null);
    const draft = noteDrafts.current.get(pullDate) ?? readTextDraft(draftKey);
    const pending = pendingNotes.get(draftKey);
    setNote(draft?.text ?? "");
    setSavedNote("");
    setNoteError(Boolean(draft && !pending));
    setDraftError(Boolean(draft && readTextDraft(draftKey)?.revision !== draft.revision));
    if (pending) watchSave(pullDate, draftKey, pending);
    setRetryNoteRead(null);
    setRestriction(null);
    // A future draft from an older build stays readable without a request that always fails.
    if (pullDate > currentDay) return;
    let current = true;
    let failed = false;
    let reconnected = false;
    const recover = dailyReadRecovery();
    let generation = 0;
    const loadNote = () => {
      if (!current || getAnonId() !== owner) return;
      const attempt = ++generation;
      const saveVersion = noteSaveVersions.current.get(draftKey) ?? 0;
      failed = false;
      reconnected = false;
      setRetryNoteRead(null);
      drawMutation.mutate(
        { data: { anonId: owner, ...pullDates(currentDay, pullDate) } },
        {
          onSuccess: (data) => {
            if (!current || attempt !== generation || activePullDateRef.current !== pullDate) return;
            if (data?.pullDate !== pullDate) {
              failed = true;
              setRetryNoteRead(() => loadNote);
              return;
            }
            setPull(data);
            // An older snapshot must not overwrite a save that cleared its draft.
            if ((noteSaveVersions.current.get(draftKey) ?? 0) !== saveVersion) return;
            setNote(noteDrafts.current.get(pullDate)?.text ?? readTextDraft(draftKey)?.text ?? data.note ?? "");
            setSavedNote(data.note ?? "");
          },
          onError: (error) => {
            if (!current || attempt !== generation) return;
            const blocked = dailyNoteRestriction(error);
            if (blocked && (blocked !== "compatibility" || historical)) {
              if ((noteSaveVersions.current.get(draftKey) ?? 0) === saveVersion) setRestriction(blocked);
              return;
            }
            // The old request can fail just after the phone comes back online.
            if (reconnected && !(error?.status >= 400 && error.status < 500)) return loadNote();
            failed = true;
            setRetryNoteRead(() => loadNote);
            recover(error, () => current && attempt === generation, loadNote);
          },
        },
      );
    };
    const reconnect = () => {
      if (failed) loadNote();
      else reconnected = true;
    };
    loadNote();
    window.addEventListener("online", reconnect);
    return () => {
      current = false;
      activePullDateRef.current = "";
      window.removeEventListener("online", reconnect);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period, selectedDateKey, currentDay, retryCheck]);

  useEffect(() => {
    const syncBirthProfile = () => setBirthProfile(readBirthProfile());
    window.addEventListener("hint.birthProfile.updated", syncBirthProfile);
    window.addEventListener("storage", syncBirthProfile);
    return () => {
      window.removeEventListener("hint.birthProfile.updated", syncBirthProfile);
      window.removeEventListener("storage", syncBirthProfile);
    };
  }, []);

  useEffect(
    () =>
      subscribeToLocalDailyReadings(() =>
        setHistoryVersion((version) => version + 1),
      ),
    [],
  );

  function saveNote() {
    if (noteLocked) return;
    const pullDate = selectedDateKey;
    const owner = getAnonId();
    const draftKey = noteKey(pullDate);
    const draft = noteDrafts.current.get(pullDate) ?? readTextDraft(draftKey);
    if (draft && draft.text !== note) return;
    if (!draft && note === savedNote && !noteError) return;
    const submitted = draft ?? writeTextDraft(draftKey, note).draft;
    const pending = pendingNotes.has(draftKey);
    const saving = saveDailyNote(draftKey, submitted, async edit => {
      assertCurrentIdentity(owner);
      const saved = await updateMutation.mutateAsync({ data: { anonId: owner, ...pullDates(currentDay, pullDate), note: edit.text, editedAt: edit.editedAt } });
      assertCurrentIdentity(owner);
      if (saved?.pullDate !== pullDate || saved.note !== edit.text) throw new Error("Note save was not confirmed");
    });
    if (!pending) watchSave(pullDate, draftKey, saving);
  }

  function cardStatus() {
    if (receiptError) return t(syncedDailyCard ? "home.savedOffline" : "dailyPull.error");
    const syncStatus = getCachedDailyReceipt("daily-card", { dailyKey: selectedDateKey })?.syncStatus;
    if (syncStatus === "conflict") return t("quality.cardConflict");
    if (syncStatus === "pending") return t("quality.cardPending");

    // The note and the receipt can arrive in either order. Neither should trigger a reveal.
    const sealedPull = pull?.pullDate === currentDay && !pull.isFlipped;
    if (selectedDateKey === currentDay && !syncedDailyCard && (todayStatus === "sealed" || sealedPull)) {
      return (
        <span className="inline-flex flex-wrap items-center gap-x-3 text-sm">
          {t("dailyPull.sealed")}
          <Link href="/app" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">
            {t("dailyPull.goToToday")}
          </Link>
        </span>
      );
    }
    return null;
  }

  function shiftActivePeriod(delta: number) {
    setCalendarOpen(false);

    if (period === "day") {
      selectDay(selectedOffset + delta);
      return;
    }

    selectPeriod(period, activeOffset + delta);
  }

  function jumpToDate(date: Date, nextPeriod: PeriodMode) {
    const normalizedDate = startOfLocalDay(date);

    setPeriod(nextPeriod);
    if (nextPeriod === "day") {
      selectDay(daysBetween(normalizedDate, today));
    } else {
      selectPeriod(nextPeriod, offsetForPeriod(nextPeriod, normalizedDate, today));
    }
    closeCalendar();
  }

  return (
    <AppScreen
      layout="daily"
      allowHorizontalPan
      contentStyle={{ paddingTop: "max(56px, calc(var(--hint-safe-top) + 16px))" }}
    >
      <div data-period={period} className="hint-daily-page grid min-w-0 grid-cols-1 gap-6">
        <div className="flex items-center gap-3">
          <h1 className="font-serif text-[26px]" style={{ color: GLASS.text }}>{t("dailyPull.title")}</h1>
          <RoomCompanion />
          {activeOffset !== 0 && (
            <button type="button" className="ml-auto min-h-11 text-sm font-semibold underline underline-offset-4"
              style={{ color: GLASS.text }} onClick={() => jumpToDate(today, "day")}>
              {calendarCopy[language][0]}
            </button>
          )}
        </div>

        <section className="hint-daily-calendar relative min-w-0">
          <div className="grid min-w-0 grid-cols-1 gap-3">
            <div className="flex items-center gap-3">
              <div
                className="flex min-w-0 flex-1 flex-wrap gap-1"
              >
                {PERIODS.map((item) => {
                  const selected = period === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => {
                        setPeriod(item.key);
                        setCalendarOpen(false);
                      }}
                      aria-pressed={selected}
                      className="min-h-11 min-w-11 flex-auto px-2 py-2 rounded-full font-sans text-[13px] leading-[1.3] font-black transition active:scale-[0.98]"
                      style={{
                        background: selected ? "var(--hint-special-action-bg)" : "transparent",
                        color: selected ? "var(--hint-special-action-text)" : GLASS.muted,
                        boxShadow: selected ? "inset 0 1px 0 rgba(255,255,255,0.42)" : "none",
                      }}
                    >
                      {t(item.labelKey)}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                ref={calendarButton}
                aria-haspopup="dialog"
                aria-controls={calendarOpen ? "daily-calendar" : undefined}
                data-testid="button-calendar-jump"
                onClick={() => setCalendarOpen((open) => !open)}
                aria-expanded={calendarOpen}
                aria-label={t("dailyPull.calendarTitle")}
                className="hint-tap-sparkle grid size-11 shrink-0 place-items-center rounded-full border"
                style={{
                  background: calendarOpen
                    ? "var(--hint-special-action-bg)"
                    : "color-mix(in srgb, var(--hint-rose) 9%, transparent)",
                  borderColor: calendarOpen
                    ? "color-mix(in srgb, var(--hint-rose) 34%, var(--hint-border))"
                    : "color-mix(in srgb, var(--hint-rose) 24%, var(--hint-border))",
                  color: calendarOpen ? "var(--hint-special-action-text)" : "var(--hint-rose)",
                }}
              >
                <CalendarDays size={15} />
              </button>
            </div>
            {period !== "day" && <div
              className="grid grid-cols-[44px_minmax(0,1fr)_44px] items-center gap-3"
            >
              <button
                type="button"
                onClick={() => shiftActivePeriod(-1)}
                aria-label={`${t("common.previous")} ${t(`dailyPull.period.${period}`)}`}
                className="grid size-11 shrink-0 place-items-center rounded-full border transition active:scale-[0.96]"
                style={{ background: "var(--hint-surface-soft)", borderColor: "var(--hint-border)", color: GLASS.text }}
              >
                <ChevronLeft size={17} />
              </button>
              <div className="hint-period-heading min-w-0 text-center">
                <p className="font-serif text-[20px] leading-[1.3]" style={{ color: GLASS.text }}>
                  {activeLabel}
                </p>
                <p className="mt-1 font-sans text-[12px] leading-[1.4] font-bold uppercase tracking-[0.13em]" style={{ color: GLASS.faint }}>
                  {activeDetail}
                </p>
              </div>
              <button
                type="button"
                onClick={() => shiftActivePeriod(1)}
                aria-label={`${t("common.next")} ${t(`dailyPull.period.${period}`)}`}
                className="grid size-11 shrink-0 place-items-center rounded-full border transition active:scale-[0.96]"
                style={{ background: "var(--hint-surface-soft)", borderColor: "var(--hint-border)", color: GLASS.text }}
              >
                <ChevronRight size={17} />
              </button>
            </div>}

            {period === "day" ? (
              <div className="grid min-w-0 grid-cols-[44px_minmax(0,1fr)_44px] items-center gap-1">
                <button
                  type="button"
                  onClick={() => shiftActivePeriod(-1)}
                  aria-label={`${t("common.previous")} ${t("dailyPull.period.day")}`}
                  className="grid size-11 shrink-0 place-items-center rounded-full transition active:scale-[0.96]"
                  style={{ color: GLASS.muted }}
                >
                  <ChevronLeft size={16} />
                </button>
                <DayDateStrip
                  options={dayOptions}
                  selectedOffset={selectedOffset}
                  onSelect={selectDay}
                />
                <button
                  type="button"
                  onClick={() => shiftActivePeriod(1)}
                  aria-label={`${t("common.next")} ${t("dailyPull.period.day")}`}
                  className="grid size-11 shrink-0 place-items-center rounded-full transition active:scale-[0.96]"
                  style={{ color: GLASS.muted }}
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            ) : <div className="grid grid-cols-5 gap-1.5">
              {periodOptions.map((option) => (
                    <button
                      key={option.key}
                      type="button"
                      onClick={() => selectPeriod(period, option.offset)}
                      aria-pressed={option.selected}
                      aria-label={`${option.label}, ${option.detail}`}
                      className="hint-tap-sparkle min-h-[48px] min-w-0 rounded-[12px] border px-1 py-1.5 text-left [overflow-wrap:anywhere] transition active:scale-[0.98]"
                      style={{
                        background: option.selected
                          ? "var(--hint-special-action-bg)"
                          : "transparent",
                        borderColor: option.selected ? "var(--hint-special-action-border)" : "transparent",
                        color: option.selected ? "var(--hint-special-action-text)" : "var(--hint-text)",
                      }}
                    >
                      <span className="block font-serif text-[13px] leading-[1.3]" style={{ color: option.selected ? "var(--hint-special-action-text)" : "var(--hint-text)" }}>
                        {period === "year" ? option.label : option.shortLabel}
                      </span>
                      <span className="mt-1 block font-sans text-[8px] leading-[1.4] font-bold uppercase tracking-normal" style={{ color: option.selected ? "color-mix(in srgb, var(--hint-special-action-text) 72%, transparent)" : "var(--hint-faint)" }}>
                        {option.shortDetail}
                      </span>
                    </button>
                  ))}
            </div>}
          </div>
          {calendarOpen ? (
            <CalendarJumpMenu
              savedDays={savedDays}
              selectedDate={selectedDate}
              currentPeriod={period}
              today={today}
              onSelect={jumpToDate}
              onClose={closeCalendar}
            />
          ) : null}
        </section>

        {periodSummary !== null ? (
          <PeriodSummaryCard summary={periodSummary} />
        ) : selectedDateKey > currentDay ? (
          <p role="status" className="text-center font-serif text-xl" style={{ color: GLASS.text }}>{calendarCopy[language][2]}</p>
        ) : (
          <DailyReportCard
            key={selectedDateKey}
            detailed
            appearance="page"
            dateOverride={selectedDate}
            cardOverride={syncedDailyCard}
            dailyHistory={dailyHistory}
            statusMessage={cardStatus()}
          />
        )}

        {period === "day" && (
          <section className="hint-daily-notes min-w-0 [&>div:first-child>p]:text-[12px] [&>div:first-child>p]:leading-[1.4]">
            <SectionLabel>{t("dailyPull.noteTitle")}</SectionLabel>
            {!noteRestriction && retryNoteRead && (
              <p className="font-serif italic text-[15px] leading-[1.6] text-center" style={{ color: GLASS.muted }}>
                {t("dailyPull.notesUnavailable")}
                <button type="button" onClick={retryNoteRead} className="min-h-11 px-3 underline">{t("quality.retry")}</button>
              </p>
            )}
            <div>
              {noteRestriction && (
                <p id="daily-note-availability" role="status" className="mb-2 text-sm" style={{ color: GLASS.muted }}>
                  {dailyNoteMessages[language][noteRestriction]}
                  {noteRestriction === "compatibility" && (
                    <button type="button" className="min-h-11 px-3 underline" onClick={() => setRetryCheck(n => n + 1)}>
                      {t("quality.retry")}
                    </button>
                  )}
                </p>
              )}
              <textarea
                aria-label={t("dailyPull.noteTitle")}
                aria-describedby={noteRestriction ? "daily-note-availability" : undefined}
                readOnly={noteLocked}
                hidden={Boolean(noteRestriction && !note)}
                value={note}
                maxLength={2000}
                onChange={(e) => {
                  if (noteLocked) return;
                  const value = e.target.value; setNote(value);
                  const result = writeTextDraft(noteKey(selectedDateKey), value);
                  noteDrafts.current.set(selectedDateKey, result.draft); setDraftError(!result.saved);
                }}
                onBlur={saveNote}
                placeholder={noteRestriction ? undefined : t("dailyPull.notePlaceholder")}
                className="h-20 w-full resize-none rounded-[22px] bg-transparent px-3.5 py-3 font-serif text-[16px] leading-[1.5] focus:outline-none"
                style={{
                  background: "color-mix(in srgb, var(--hint-input-bg) 86%, transparent)",
                  border: `1px solid ${GLASS.border}`,
                  color: GLASS.text,
                  boxShadow: "inset 0 1px 0 rgba(255,255,255,0.18)",
                }}
                data-testid="input-pull-note"
              />
              {draftError && <p role="status">{t("quality.draftFailed")}</p>}
              {!noteLocked && noteError && <button type="button" onClick={saveNote} className="min-h-11 text-sm">{t("quality.saveRetry")}</button>}
              <div hidden={Boolean(noteRestriction)} className="mt-2 flex min-h-4 items-center justify-between">
                <span className="font-sans text-[12px] leading-[1.4]" style={{ color: GLASS.faint }}>
                  {updateMutation.isPending
                    ? t("profile.keeping")
                    : note === savedNote && savedNote
                      ? t("dailyPull.kept")
                      : ""}
                </span>
              </div>
            </div>
          </section>
        )}
      </div>
    </AppScreen>
  );
}
