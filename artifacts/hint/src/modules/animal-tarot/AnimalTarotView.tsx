import { useLocalDay } from "../../lib/useLocalDay";
import { getDailyPullById } from "../home/data/dailyPulls";
import { useMotionPolicy } from "../../lib/motionPolicy";
import { roomClosed } from "../../lib/releaseFeatures";
import { LocalizedText, translateText } from "../../lib/LocalizedText";
import { useLanguage } from "../../lib/i18n";
import { markRoomVisitStarted, roomVisitWasClosed } from "../../components/app/roomVisits";
import { useRoomVisit } from "../../components/app/RoomVisitBoundary";
import { roomResumeText } from "../../components/app/roomResumeCopy";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import {
  Bird,
  Bookmark,
  Cat,
  Check,
  Compass,
  Feather,
  MessageCircle,
  Moon,
  PawPrint,
  Rabbit,
  RefreshCcw,
  Shield,
  Sparkles,
  Wind,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { AppScreen, GlassPanel, SectionLabel, SpaceNavigation } from "../../components/app/AppChrome";
import { ACCENT, GLASS } from "../../modules/hold/atmosphere";
import { getAnonId, getLocalDateString } from "../../lib/identity";
import {
  getCachedDailyReceipt, subscribeToDailyReceiptFallbacks,
  getOrCreateDailyReceipt,
  openDailyReceipt, syncDailyReceipt,
  type DailyReceipt,
} from "../../lib/dailyReceipts";
import { RITUAL_TAROT_DECK } from "../../modules/tarot/logic/createHiddenDeck";
import { getTarotCardImage } from "../../modules/tarot/logic/cardImageMap";
import { saveLocalCollectionUnlock } from "../../shared/tarot/cardCollection";
import { SafeImage } from "../../shared/ui/SafeImage";
import "./animal-tarot.css";

type AnimalSpirit = {
  id: string;
  name: string;
  title: string;
  icon: LucideIcon;
  aura: string;
  companionCardId: string;
  emotionalMeaning: string;
  todaysMessage: string;
  reflectionPrompt: string;
  task: string;
};

type DrawPhase = "loading" | "intro" | "revealing" | "revealed";


const ANIMAL_SPIRITS: AnimalSpirit[] = [
  {
    id: "moon-moth",
    name: "Moon Moth",
    title: "Soft signal",
    icon: Feather,
    aura: "#b8d7ff",
    companionCardId: "2-high-priestess",
    emotionalMeaning: "You are picking up a quiet truth before it has words.",
    todaysMessage: "Move toward the thing that keeps glowing after everything else gets loud.",
    reflectionPrompt: "What small signal has been repeating, even when you try to ignore it?",
    task: "Choose one quiet action before asking for another sign.",
  },
  {
    id: "black-cat",
    name: "Black Cat",
    title: "Threshold",
    icon: Cat,
    aura: "#cba6c4",
    companionCardId: "18-moon",
    emotionalMeaning: "Your instinct noticed a doorway before your mind named it.",
    todaysMessage: "Trust the pause. You do not need to cross every threshold the moment it appears.",
    reflectionPrompt: "Where is your body asking you to slow down before you answer?",
    task: "Wait one breath longer before replying to anything emotionally loaded.",
  },
  {
    id: "white-stag",
    name: "White Stag",
    title: "Direction",
    icon: Compass,
    aura: "#e8cc96",
    companionCardId: "7-chariot",
    emotionalMeaning: "Dignity is the compass. Performance is only noise.",
    todaysMessage: "Choose the path that lets you stand taller tomorrow.",
    reflectionPrompt: "Which option feels quieter but more self-respecting?",
    task: "Make one clean decision and leave the explanation short.",
  },
  {
    id: "night-swan",
    name: "Night Swan",
    title: "Release",
    icon: Bird,
    aura: "#8bded6",
    companionCardId: "13-death",
    emotionalMeaning: "Something can be graceful and still be complete.",
    todaysMessage: "Let the old shape leave cleanly. Do not keep touching the ending to prove it mattered.",
    reflectionPrompt: "What are you ready to stop carrying with both hands?",
    task: "Remove one reminder that keeps reopening the same feeling.",
  },
  {
    id: "amber-fox",
    name: "Amber Fox",
    title: "Strategy",
    icon: Wind,
    aura: "#f1a66b",
    companionCardId: "1-magician",
    emotionalMeaning: "You do not need more force. You need cleaner timing.",
    todaysMessage: "Move lightly. Say less, observe more, and use the opening that is already there.",
    reflectionPrompt: "Where would subtlety work better than pressure today?",
    task: "Take the smallest useful step without announcing it first.",
  },
  {
    id: "silver-rabbit",
    name: "Silver Rabbit",
    title: "Sensitivity",
    icon: Rabbit,
    aura: "#d8d4ff",
    companionCardId: "14-temperance",
    emotionalMeaning: "Your sensitivity is information, not weakness.",
    todaysMessage: "Protect your pace. The right thing will not require you to abandon your nervous system.",
    reflectionPrompt: "What boundary would make today feel breathable again?",
    task: "Create a soft limit around one draining conversation or task.",
  },
  {
    id: "golden-lion",
    name: "Golden Lion",
    title: "Courage",
    icon: Shield,
    aura: "#ffd16f",
    companionCardId: "8-strength",
    emotionalMeaning: "Real courage is steady, not loud.",
    todaysMessage: "Hold your ground without hardening your heart.",
    reflectionPrompt: "What would calm confidence choose here?",
    task: "Name your position once, clearly, and do not negotiate with panic.",
  },
];

function hashString(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function fallbackAnimalId(anonId = getAnonId(), dayKey = getLocalDateString()): AnimalSpirit["id"] {
  const index = hashString(`${anonId}:${dayKey}:animal-tarot`) % ANIMAL_SPIRITS.length;
  return (ANIMAL_SPIRITS[index] ?? ANIMAL_SPIRITS[0]!).id;
}

function getAnimalById(id: string): AnimalSpirit {
  return ANIMAL_SPIRITS.find((animal) => animal.id === id) ?? ANIMAL_SPIRITS[0]!;
}

function companionCard(cardId: string) {
  const card = RITUAL_TAROT_DECK.find((item) => item.cardId === cardId) ?? RITUAL_TAROT_DECK[0]!;
  return {
    ...card,
    image: getTarotCardImage(card.cardId, "hint-classic") ?? getTarotCardImage(card.cardId),
  };
}

function SpiritCard({
  animal,
  cardImage,
  revealed,
  compact = false,
}: {
  animal: AnimalSpirit;
  cardImage: string | null;
  revealed: boolean;
  compact?: boolean;
}) {
  const { t } = useLanguage();
  const Icon = animal.icon;
  return (
    <div className={`animal-spirit-card ${revealed ? "is-revealed" : ""} ${compact ? "is-compact" : ""}`}>
      <div className="animal-card-aura" style={{ background: animal.aura }} />
      <div className="animal-card-face animal-card-back">
        <div className="animal-card-inner-ring" />
        <PawPrint size={compact ? 26 : 34} strokeWidth={1.5} />
        <span><LocalizedText text={"Animal Tarot"} /></span>
      </div>
      <div className="animal-card-face animal-card-front" aria-hidden={!revealed} style={{ visibility: revealed ? "visible" : "hidden" }}>
        {cardImage && (
          <SafeImage
            src={cardImage}
            alt=""
            className="absolute inset-0 h-full w-full object-contain"
            fallbackClassName="absolute inset-0 h-full w-full rounded-[20px]"
            fallbackLabel={t("animalTarot.imageFallback")}
          />
        )}
        <div className="animal-card-veils" />
        <div className="animal-card-symbol" style={{ borderColor: animal.aura, color: animal.aura }}>
          <Icon size={compact ? 28 : 38} strokeWidth={1.45} />
        </div>
        <div className="animal-card-copy">
          <span>{animal.title}</span>
          <strong>{animal.name}</strong>
        </div>
      </div>
    </div>
  );
}

function ReadingBlock({
  label,
  children,
}: {
  label: string;
  children: string;
}) {
  return (
    <div className="hint-app-card rounded-[16px] border px-4 py-3" style={{ borderColor: GLASS.border }}>
      <p className="font-sans text-[10px] font-black uppercase tracking-[0.16em]" style={{ color: GLASS.faint }}>
        <span aria-hidden="true" className="hint-action-shadow" data-copy={label} />
        {label}
      </p>
      <p className="mt-2 font-sans text-[13px] leading-relaxed" style={{ color: GLASS.muted }}>
        <span aria-hidden="true" className="hint-action-shadow" data-copy={children} />
        {children}
      </p>
    </div>
  );
}

const animalCopy = {
  en: ["Think of one question. Your animal and its companion card will give you a prompt to take into your day.", "We couldn’t load today’s animal.", "Finding today’s animal…"],
  zh: ["想一个问题。今天的动物和它的伙伴牌会给你一个值得思考的提示。", "无法加载今天的动物。", "正在寻找今天的动物…"],
  es: ["Piensa en una pregunta. Tu animal y su carta te darán una pista para reflexionar hoy.", "No se pudo cargar el animal de hoy.", "Buscando el animal de hoy…"],
  ja: ["問いを一つ思い浮かべてください。今日の動物とペアのカードが考えるヒントをくれます。", "今日の動物を読み込めませんでした。", "今日の動物を探しています…"],
  ko: ["질문 하나를 떠올려 보세요. 오늘의 동물과 짝을 이루는 카드가 생각할 거리를 건넵니다.", "오늘의 동물을 불러오지 못했어요.", "오늘의 동물을 찾고 있어요…"],
} as const;

export function AnimalTarotView() {
  const { reduced, pageVisible } = useMotionPolicy();
  const { t, language } = useLanguage();
  const anonId = useMemo(() => getAnonId(), []);
  const [freshEntry] = useState(() => roomVisitWasClosed("animal-tarot"));
  const dailyKey = useLocalDay();
  const drawGeneration = useRef(0);
  const revealTimer = useRef<number | null>(null);
  const fallbackAssignedCardId = useMemo(() => fallbackAnimalId(anonId, dailyKey), [anonId, dailyKey]);
  const [receipt, setReceipt] = useState<DailyReceipt | null>(null);
  const [phase, setPhase] = useState<DrawPhase>("loading");
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [retrying, setRetrying] = useState(false);
  const [intro, unavailable, finding] = animalCopy[language];
  useRoomVisit({ room: "animal-tarot", hasProgress: phase === "revealing" || phase === "revealed", onLeave: () => {
    drawGeneration.current++;
    if (revealTimer.current !== null) window.clearTimeout(revealTimer.current);
  } });

  useEffect(() => {
    let cancelled = false;
    setPhase("loading");
    setRetrying(false);
    setReceipt(null);
    setSaved(false);
    setSaveError(false);
    getOrCreateDailyReceipt("animal-tarot", { anonId, dailyKey, fallbackAssignedCardId })
      .then((nextReceipt) => {
        if (cancelled) return;
        if (!ANIMAL_SPIRITS.some(item => item.id === nextReceipt.assignedCardId)) {
          setPhase("intro");
          return;
        }
        setReceipt(nextReceipt);
        setPhase(nextReceipt.openedAt && !freshEntry ? "revealed" : "intro");
      })
      .catch(() => {
        if (cancelled) return;
        setReceipt(null);
        setPhase("intro");
      });
    return () => {
      cancelled = true;
      drawGeneration.current++;
      if (revealTimer.current !== null) window.clearTimeout(revealTimer.current);
    };
  }, [anonId, dailyKey, fallbackAssignedCardId, freshEntry, attempt]);
  useEffect(() => subscribeToDailyReceiptFallbacks(() => {
    const cached = getCachedDailyReceipt("animal-tarot", { anonId, dailyKey });
    if (cached && ANIMAL_SPIRITS.some(item => item.id === cached.assignedCardId)) setReceipt(cached);
  }), [anonId, dailyKey]);

  const rawAnimal = getAnimalById(receipt?.assignedCardId ?? fallbackAssignedCardId);
  const animal = { ...rawAnimal, ...Object.fromEntries(["name", "title", "emotionalMeaning", "todaysMessage", "reflectionPrompt", "task"].map(key => [key, translateText(rawAnimal[key as keyof AnimalSpirit] as string, language)])) };
  const companion = { ...companionCard(animal.companionCardId), name: getDailyPullById(animal.companionCardId, language).cardName };
  const revealed = phase === "revealed";
  const revealing = phase === "revealing";
  const loading = phase === "loading";
  const canReplay = Boolean(receipt?.openedAt);
  const collectionOpen = !roomClosed("/app/collection");


  function finishReveal(generation: number, delay: number) {
    revealTimer.current = window.setTimeout(() => { if (generation === drawGeneration.current) setPhase("revealed"); }, reduced ? 16 : delay);
  }
  useEffect(() => {
    if (phase !== "revealing" || (!reduced && pageVisible)) return;
    if (revealTimer.current !== null) window.clearTimeout(revealTimer.current);
    setPhase("revealed");
  }, [phase, reduced, pageVisible]);
  function drawAnimal() {
    if (!receipt || phase === "revealing") return;
    markRoomVisitStarted("animal-tarot");
    const generation = ++drawGeneration.current;
    // Persist before showing the card face, including when leaving during the animation.
    const sync = openDailyReceipt("animal-tarot", { anonId, dailyKey, fallbackAssignedCardId: receipt.assignedCardId });
    setReceipt(getCachedDailyReceipt("animal-tarot", { anonId, dailyKey }) ?? receipt);
    setSaved(false); setSaveError(false); setPhase("revealing");
    finishReveal(generation, 1280);
    void sync.then(opened => {
      if (generation === drawGeneration.current) setReceipt(opened);
    }).catch(() => {
      if (generation !== drawGeneration.current) return;
      const cached = getCachedDailyReceipt("animal-tarot", { anonId, dailyKey });
      if (cached?.openedAt) { setReceipt(cached); return; }
      window.clearTimeout(revealTimer.current ?? undefined);
      setReceipt(null);
      setPhase("intro");
    });
  }
  async function retrySync() {
    if (!receipt?.openedAt || retrying) return;
    const generation = drawGeneration.current;
    setRetrying(true);
    try {
      const result = await syncDailyReceipt(receipt);
      if (generation === drawGeneration.current) setReceipt(result);
    } catch { /* Keep the revealed animal and its retry action. */ }
    finally { if (generation === drawGeneration.current) setRetrying(false); }
  }
  function replayReveal() {
    if (phase === "revealing") return;
    markRoomVisitStarted("animal-tarot");
    const generation = ++drawGeneration.current;
    setSaved(false); setSaveError(false); setPhase("revealing");
    finishReveal(generation, 1180);
  }

  function saveToCollection() {
    const result = saveLocalCollectionUnlock(companion.cardId, "animal");
    setSaved(Boolean(result));
    setSaveError(!result);
  }

  return (
    <AppScreen>
      <SpaceNavigation />
      <header className="animal-tarot-hero mb-6">
        <div className="animal-hero-orbit" aria-hidden />
        <div className="relative z-10">
          <p className="hint-readable-text font-sans text-[10px] font-black uppercase tracking-[0.24em]" style={{ color: "var(--hint-readable-gold)" }}><LocalizedText text={" Animal Tarot "} /></p>
          <h1 className="mt-2 font-serif text-[34px] leading-none sm:text-[42px]" style={{ color: GLASS.text }}><LocalizedText text={" Animal Terrace "} /></h1>
          <p className="hint-readable-text mt-3 max-w-2xl font-sans text-[13px] leading-relaxed sm:text-[14px]" style={{ color: "var(--hint-readable-copy)" }}>{roomResumeText(language, "sameAnimal")}</p>
          <div className="mt-5 flex flex-wrap gap-2">
            {["animalTarot.chip.instinct", "animalTarot.chip.emotion", "animalTarot.chip.today"].map((item) => (
              <span
                key={item}
                className="rounded-full border px-3 py-1.5 font-sans text-[10px] font-black uppercase tracking-[0.14em]"
                style={{ color: GLASS.text, borderColor: GLASS.border, background: "color-mix(in srgb, var(--hint-surface-soft) 78%, transparent)" }}
              >
                {t(item)}
              </span>
            ))}
          </div>
        </div>
      </header>

      <GlassPanel hero className="animal-tarot-stage" padded={false}>
        <div className="animal-stage-sky" aria-hidden />
        <div className="relative z-10 grid gap-6 p-5 sm:p-6">
          <div className="animal-card-stage">
            {(revealing || revealed) && <div className="animal-burst-rings" aria-hidden />}
            <SpiritCard animal={animal} cardImage={companion.image} revealed={revealed || revealing} />
          </div>

          <div>
            {!loading && !receipt && (
              <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>{unavailable}</span>
                <button type="button" className="min-h-11 px-2 font-semibold underline" onClick={() => setAttempt(value => value + 1)}>
                  {t("quality.retry")}
                </button>
              </div>
            )}
            {receipt && (receipt.syncStatus === "conflict" || receipt.syncStatus === "pending") && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-[16px] border px-4 py-3" style={{ borderColor: GLASS.border }}>
                <p role="status" className="flex-1 text-sm leading-relaxed" style={{ color: GLASS.text }}>
                  {t(receipt.syncStatus === "conflict" ? "quality.cardConflict" : receipt.persistence === "memory" ? "quality.cardMemory" : "quality.cardPending")}
                </p>
                {revealed && receipt.openedAt && receipt.syncStatus === "pending" && (
                  <button type="button" className="min-h-11 px-2 text-sm font-semibold underline" disabled={retrying} onClick={retrySync}>
                    {t("quality.retry")}
                  </button>
                )}
              </div>
            )}
            {receipt && <SectionLabel readable>{revealed ? animal.title : t("animalTarot.ritual")}</SectionLabel>}
            {loading && (
              <div className="py-6">
                <h2 className="font-serif text-[34px] leading-tight" style={{ color: GLASS.text }}>{finding}</h2>
              </div>
            )}

            {receipt && !loading && !revealed && !revealing && (
              <>
                <h2 className="font-serif text-[32px] leading-tight sm:text-[38px]" style={{ color: GLASS.text }}><LocalizedText text={" Let one animal step forward. "} /></h2>
                <p className="mt-4 max-w-lg font-sans text-[14px] leading-relaxed" style={{ color: GLASS.muted }}>{intro}</p>
                <div className="mt-6 grid gap-3 sm:grid-cols-3">
                  {[
                    ["1", t("animalTarot.step.hold")],
                    ["2", t("animalTarot.step.draw")],
                    ["3", t("animalTarot.step.use")],
                  ].map(([step, copy]) => (
                    <div key={step} className="hint-card-lift rounded-[16px] border px-3 py-3" style={{ borderColor: GLASS.border, background: "color-mix(in srgb, var(--hint-surface-soft) 76%, transparent)" }}>
                      <span className="font-serif text-[22px]" style={{ color: ACCENT.gold }}>{step}</span>
                      <p className="mt-1 font-sans text-[11px] leading-snug" style={{ color: GLASS.muted }}>{copy}</p>
                    </div>
                  ))}
                </div>
              </>
            )}

            {revealing && (
              <div className="py-6">
                <h2 className="font-serif text-[34px] leading-tight" style={{ color: GLASS.text }}><LocalizedText text={" The terrace is opening. "} /></h2>
                <p className="mt-4 font-sans text-[14px] leading-relaxed" style={{ color: GLASS.muted }}><LocalizedText text={" The animal is stepping through the card. Stay with the first feeling you notice. "} /></p>
              </div>
            )}

            {revealed && (
              <div className="animal-reading">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <p className="font-sans text-[10px] font-black uppercase tracking-[0.18em]" style={{ color: ACCENT.aqua }}><LocalizedText text={" Today's animal "} /></p>
                    <h2 className="mt-1 font-serif text-[42px] leading-none" style={{ color: GLASS.text }}>
                      {animal.name}
                    </h2>
                  </div>
                  <div className="rounded-full border px-3 py-1.5 font-sans text-[10px] font-black uppercase tracking-[0.16em]" style={{ color: ACCENT.gold, borderColor: "rgba(206,178,110,0.28)", background: "rgba(206,178,110,0.08)" }}><LocalizedText text={" Companion: "} />{companion.name}
                  </div>
                </div>

                <div className="mt-5 grid gap-3">
                  <ReadingBlock label={t("animalTarot.emotionalMeaning")}>{animal.emotionalMeaning}</ReadingBlock>
                  <ReadingBlock label={t("animalTarot.todaysMessage")}>{animal.todaysMessage}</ReadingBlock>
                  <ReadingBlock label={t("animalTarot.reflectionPrompt")}>{animal.reflectionPrompt}</ReadingBlock>
                  <ReadingBlock label={t("animalTarot.energyTask")}>{animal.task}</ReadingBlock>
                </div>
              </div>
            )}

            <div className="mt-6 flex flex-wrap gap-3">
              {receipt && !loading && !revealing && !revealed && (
                <button type="button" onClick={drawAnimal} className="animal-primary-button hint-tap-sparkle" disabled={!receipt}>
                  <Sparkles size={16} /><LocalizedText text={" Draw animal card "} /></button>
              )}
              {revealing && (
                <button type="button" className="animal-primary-button hint-tap-sparkle is-loading" disabled>
                  <Moon size={16} /><LocalizedText text={" Revealing "} /></button>
              )}
              {revealed && (
                <>
                  {collectionOpen && <button type="button" onClick={saveToCollection} className="animal-primary-button hint-tap-sparkle">
                    {saved ? <Check size={16} /> : <Bookmark size={16} />}
                    {saved ? t("quality.savedLocal") : saveError ? t("quality.saveRetry") : t("quality.saveCollection")}
                  </button>}
                  <button type="button" disabled={retrying} onClick={canReplay ? replayReveal : drawAnimal} className={collectionOpen ? "animal-secondary-button hint-tap-sparkle" : "animal-primary-button hint-tap-sparkle"}>
                    <RefreshCcw size={15} /><LocalizedText text={" Replay reveal "} /></button>
                </>
              )}
            </div>
          </div>
        </div>
      </GlassPanel>

      <section className="mt-6 grid gap-3 sm:grid-cols-2">
        <Link href="/app/tarot" className="animal-action-card hint-tap-sparkle hint-card-lift">
          <Sparkles size={17} />
          <span><LocalizedText text={"Draw in Tarot Room"} /></span>
        </Link>
        <Link href="/app/daily" className="animal-action-card hint-tap-sparkle hint-card-lift">
          <Moon size={17} />
          <span><LocalizedText text={"Open Daily Draw"} /></span>
        </Link>
        {collectionOpen && <Link href="/app/collection" className="animal-action-card hint-tap-sparkle hint-card-lift">
          <Bookmark size={17} />
          <span><LocalizedText text={"Open Collection"} /></span>
        </Link>}
        <Link href="/app/ask" className="animal-action-card hint-tap-sparkle hint-card-lift">
          <MessageCircle size={17} />
          <span><LocalizedText text={"Ask Hint"} /></span>
        </Link>
      </section>
    </AppScreen>
  );
}
