import { LocalizedText } from "../../lib/LocalizedText";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Lock, Sparkles } from "lucide-react";
import { GLASS } from "../../modules/hold/atmosphere";
import type { CollectionCard } from "../../shared/tarot/cardCollection";
import { SafeImage } from "../../shared/ui/SafeImage";
import "./rare-card-unlock.css";
import { useMotionPolicy } from "../../lib/motionPolicy";
import { useLanguage } from "../../lib/i18n";
import { publicAsset } from "../../lib/publicAsset";

const FALLBACK_IMAGE = publicAsset("brand/tarot/cards/19-TheSun.jpg");
const ANIMATION_DURATION_MS = 4300;

function RareCardBack({ large = false }: { large?: boolean }) {
  return (
    <div className={large ? "rare-card-back rare-card-back-large" : "rare-card-back"}>
      <div className="rare-card-back-pattern" aria-hidden="true" />
      <Lock size={large ? 28 : 22} />
    </div>
  );
}

function RareCardFront({
  card,
  image,
  large = false,
}: {
  card: CollectionCard;
  image: string;
  large?: boolean;
}) {
  return (
    <div className={large ? "rare-card-front rare-card-front-large" : "rare-card-front"}>
      <SafeImage
        src={image}
        alt={card.name}
        loading="eager"
        className="h-full w-full object-contain"
        fallbackClassName="h-full w-full rounded-[14px]"
        fallbackLabel="Card"
      />
      <span className="rare-badge">
        <Sparkles size={large ? 14 : 11} /><LocalizedText text={" Rare "} /></span>
    </div>
  );
}

function PopoutAnimation({
  card,
  image,
  animationKey,
}: {
  card: CollectionCard;
  image: string;
  animationKey: number;
}) {
  const { t } = useLanguage();
  return (
    <div
      key={animationKey}
      className="rare-popout-layer"
      role="status"
      aria-live="polite"
      aria-label={t("quality.openRare").replace("{card}", card.name)}
      data-testid="rare-card-popout"
    >
      <div className="rare-popout-stage" aria-hidden="true">
        <div className="rare-popout-orb" />
        <div className="rare-popout-ring rare-popout-ring-gold" />
        <div className="rare-popout-ring rare-popout-ring-aqua" />
        <div className="rare-popout-ring rare-popout-ring-thin" />
        <div className="rare-popout-rays" />
        <div className="rare-popout-shards">
          <span />
          <span />
          <span />
          <span />
          <span />
          <span />
          <span />
          <span />
        </div>
        <div className="rare-popout-card-shell">
          <RareCardBack large />
          <RareCardFront card={card} image={image} large />
        </div>
      </div>
    </div>
  );
}

export function RareCardUnlock({
  card,
  autoUnlockKey = 0,
  onUnlock,
  rewardOpened = card.unlocked,
  lockedMessage,
  canUnlock = false,
  statusMessage,
}: {
  card: CollectionCard;
  autoUnlockKey?: number;
  onUnlock: (cardId: string) => boolean;
  rewardOpened?: boolean;
  lockedMessage?: string;
  canUnlock?: boolean;
  statusMessage?: string;
}) {
  const { reduced, pageVisible } = useMotionPolicy();
  const { t } = useLanguage();
  const [isAnimating, setIsAnimating] = useState(false);
  const [animationKey, setAnimationKey] = useState(0);
  // A revealed reward is viewable even when Collection persistence has failed.
  const [revealComplete, setRevealComplete] = useState(card.unlocked || rewardOpened);
  const timerRef = useRef<number | null>(null);
  const frameRef = useRef<number | null>(null);
  const lastAutoUnlockKeyRef = useRef(0);
  const playingRef = useRef(false);
  const revealedRef = useRef(card.unlocked || rewardOpened);

  const cardImage = card.image ?? FALLBACK_IMAGE;
  const frontVisible = isAnimating || revealComplete;
  const unlockStateClass = isAnimating ? "is-unlocking" : revealComplete ? "is-saved" : "";

  useEffect(() => {
    revealedRef.current = card.unlocked || rewardOpened;
    setRevealComplete(card.unlocked || rewardOpened);
  }, [card.cardId, card.unlocked, rewardOpened]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      if (frameRef.current) window.cancelAnimationFrame(frameRef.current);
    };
  }, []);

  useEffect(() => {
    if (!reduced && pageVisible) return;
    if (timerRef.current) window.clearTimeout(timerRef.current);
    if (frameRef.current) window.cancelAnimationFrame(frameRef.current);
    timerRef.current = null; frameRef.current = null; playingRef.current = false;
    setIsAnimating(false);
  }, [reduced, pageVisible]);

  useEffect(() => {
    if (autoUnlockKey > 0 && autoUnlockKey !== lastAutoUnlockKeyRef.current) {
      lastAutoUnlockKeyRef.current = autoUnlockKey;
      playRareMoment();
    }
    // playRareMoment intentionally reads current card/reward state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoUnlockKey]);

  function playRareMoment() {
    if (playingRef.current || !pageVisible) return;
    if (!revealedRef.current && !canUnlock) return;
    playingRef.current = true;
    if (!revealedRef.current && !onUnlock(card.cardId)) {
      playingRef.current = false;
      return;
    }

    if (timerRef.current) window.clearTimeout(timerRef.current);
    if (frameRef.current) window.cancelAnimationFrame(frameRef.current);

    setIsAnimating(false);
    revealedRef.current = true;
    setRevealComplete(true);
    if (reduced) { playingRef.current = false; return; }

    frameRef.current = window.requestAnimationFrame(() => {
      frameRef.current = null;
      setAnimationKey((value) => value + 1);
      setIsAnimating(true);

      timerRef.current = window.setTimeout(() => {
        setIsAnimating(false);
        playingRef.current = false;
        timerRef.current = null;
      }, ANIMATION_DURATION_MS);
    });
  }

  return (
    <section className="rare-unlock-panel">
      <div className="rare-unlock-copy">
        <p className="hint-readable-text font-sans text-[11px] font-bold uppercase tracking-[0.2em]" style={{ color: "var(--hint-readable-gold)" }}><LocalizedText text={" Rare card unlock "} /></p>
        <h2 className="mt-4 font-serif text-[28px] font-light leading-tight sm:text-[40px]" style={{ color: GLASS.text }}><LocalizedText text={" Some nights, the deck gives back. "} /></h2>
        <p className="hint-readable-text mt-4 max-w-md font-sans text-[13.5px] leading-relaxed sm:text-[15px]" style={{ color: "var(--hint-readable-copy)" }}>
          {lockedMessage ?? "Keep a streak and rarer arcana surface. Turn tonight's reward and see what came up for you."}
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={playRareMoment}
            disabled={!canUnlock && !revealComplete}
            aria-describedby="collection-reward-status"
            className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full px-5 py-2.5 font-sans text-[13px] font-black disabled:cursor-wait disabled:opacity-70"
            style={{ color: "#231d2a", background: "linear-gradient(135deg, #f6df9f, #cba866)", boxShadow: "0 16px 30px rgba(219,142,85,0.22)" }}
          >
            <Sparkles size={15} />
            {t(revealComplete ? "quality.replayRare" : "quality.openRare").replace("{card}", card.name)}
          </button>
        </div>
        <p id="collection-reward-status" role="status" aria-live="polite" className="hint-readable-text mt-3 text-sm" style={{ color: "var(--hint-readable-copy)" }}>{statusMessage ?? (card.unlocked ? t("quality.savedLocal") : "")}</p>
      </div>

      <div className={`rare-unlock-stage ${unlockStateClass}`}>
        <div className={frontVisible ? "rare-aura is-visible" : "rare-aura"} />
        <div className={`rare-stage-ring rare-stage-ring-gold ${isAnimating ? "is-unlocking" : ""}`} aria-hidden="true" />
        <div className={`rare-stage-ring rare-stage-ring-aqua ${isAnimating ? "is-unlocking" : ""}`} aria-hidden="true" />
        <div className={`rare-card-wrap ${unlockStateClass}`}>
          <RareCardBack />
          <RareCardFront card={card} image={cardImage} />
        </div>
      </div>

      {isAnimating && typeof document !== "undefined"
        ? createPortal(
            <PopoutAnimation card={card} image={cardImage} animationKey={animationKey} />,
            document.body,
          )
        : null}
    </section>
  );
}
