import { LocalizedText } from "../../lib/LocalizedText";
import { useLanguage } from "../../lib/i18n";
import { wasDailyHistoryCleared } from "../../lib/clearHistory";
import { getAnonId, getLocalDateString } from "../../lib/identity";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocalDay } from "../../lib/useLocalDay";
import { Link } from "wouter";
import { Lock, Sparkles } from "lucide-react";
import { AppScreen, GlassPanel, SectionLabel, SpaceNavigation } from "../../components/app/AppChrome";
import {
  getOrCreateDailyReceipt,
  openDailyReceipt,
  getCachedDailyReceipt,
  subscribeToDailyReceiptFallbacks,
  type DailyReceipt,
} from "../../lib/dailyReceipts";
import { ACCENT, GLASS } from "../../modules/hold/atmosphere";
import { useCardCollection } from "../../shared/hooks/useCardCollection";
import { SafeImage } from "../../shared/ui/SafeImage";
import {
  getDailyCollectionReward,
  saveLocalCollectionUnlock,
} from "../../shared/tarot/cardCollection";
import { RareCardUnlock } from "./RareCardUnlock";
import { rewardCopy } from "./rewardCopy";
import { getDailyPullById } from "../home/data/dailyPulls";

function formatDate(iso?: string) {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString(document.documentElement.lang || "en", { month: "short", day: "numeric" });
}

function CollectionCardTile({
  card,
  compact = false,
  rewardPending = false,
}: {
  card: { image: string | null; name: string; unlocked: boolean; rare: boolean };
  compact?: boolean;
  rewardPending?: boolean;
}) {
  const showArtwork = Boolean(card.image);

  return (
    <div
      className="hint-card-lift relative h-full w-full overflow-hidden rounded-[14px] border"
      style={{
        borderColor: card.unlocked
          ? "color-mix(in srgb, var(--hint-gold, #cba866) 36%, var(--hint-border))"
          : card.rare
            ? "color-mix(in srgb, var(--hint-gold, #cba866) 24%, var(--hint-border))"
            : GLASS.border,
        background: card.unlocked
          ? "color-mix(in srgb, var(--hint-surface-soft) 72%, transparent)"
          : "var(--hint-deck-card-bg)",
        boxShadow: card.unlocked || rewardPending
          ? "0 14px 30px color-mix(in srgb, var(--hint-lavender) 10%, transparent), inset 0 1px 0 rgba(255,255,255,0.42)"
          : "inset 0 0 28px color-mix(in srgb, var(--hint-gold, #cba866) 7%, transparent)",
      }}
    >
      {showArtwork ? (
        <SafeImage
          src={card.image}
          alt={card.name}
          loading={compact ? "lazy" : "eager"}
          className={[
            "h-full w-full object-contain transition duration-500",
            card.unlocked ? "opacity-100" : "scale-[1.04] opacity-[0.38] blur-[1.4px] saturate-[0.65]",
          ].join(" ")}
          fallbackClassName="h-full w-full rounded-[8px]"
          fallbackLabel="Card"
        />
      ) : (
        <div
          className="h-full w-full"
          style={{
            background:
              "radial-gradient(circle at 50% 26%, color-mix(in srgb, var(--hint-gold, #cba866) 18%, transparent), transparent 34%), var(--hint-deck-card-bg)",
          }}
        />
      )}

      {!card.unlocked ? (
        <div
          className="absolute inset-0 grid place-items-center"
          style={{
            background:
              "linear-gradient(180deg, color-mix(in srgb, var(--hint-surface) 8%, transparent), color-mix(in srgb, var(--hint-deck-card-bg) 58%, transparent)), radial-gradient(circle at 50% 36%, color-mix(in srgb, var(--hint-gold, #cba866) 12%, transparent), transparent 58%)",
          }}
        >
          <span
            className="grid size-8 place-items-center rounded-full border backdrop-blur-md"
            style={{
              borderColor: card.rare ? "color-mix(in srgb, var(--hint-gold, #cba866) 46%, var(--hint-border))" : "var(--hint-border)",
              color: card.rare ? ACCENT.gold : GLASS.faint,
              background: "color-mix(in srgb, var(--hint-surface) 58%, transparent)",
              boxShadow: card.rare ? "0 0 24px color-mix(in srgb, var(--hint-gold, #cba866) 16%, transparent)" : "none",
            }}
          >
            <Lock size={compact ? 13 : 15} />
          </span>
        </div>
      ) : null}
    </div>
  );
}

export function CardCollectionView() {
  const { t, language } = useLanguage();
  const owner = getAnonId();
  const day = useLocalDay();
  const activeDay = useRef(day); activeDay.current = day;
  const activeOwner = useRef(owner); activeOwner.current = owner;
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const [saveError, setSaveError] = useState(false);
  const rawCollection = useCardCollection();
  const localizeCard = (card: typeof rawCollection.cards[number]) => ({ ...card, name: getDailyPullById(card.cardId, language).cardName });
  const collection = { ...rawCollection, cards: rawCollection.cards.map(localizeCard), recent: rawCollection.recent.map(localizeCard) };
  const fallbackReward = useMemo(() => getDailyCollectionReward(owner), [owner, day]);
  const [loadedReward, setDailyReward] = useState<DailyReceipt | null>(null);
  const dailyReward = loadedReward?.anonId === owner && loadedReward.dailyKey === day ? loadedReward : null;
  const rewardCardId = dailyReward?.assignedCardId ?? fallbackReward.cardId;
  const defaultRareCard = collection.cards.find((card) => card.cardId === rewardCardId)
    ?? collection.cards.find((card) => card.rare && !card.unlocked)
    ?? collection.cards.find((card) => card.rare)
    ?? collection.cards[0]!;
  const [selectedRareCardId, setSelectedRareCardId] = useState(defaultRareCard.cardId);
  const [rareCardActivation, setRareCardActivation] = useState<{ owner: string; day: string; cardId: string; key: number } | null>(null);
  const activationKey = useRef(0);
  const selectedRareCard = collection.cards.find((card) => card.cardId === selectedRareCardId) ?? defaultRareCard;
  const progress = Math.round((collection.unlocked / collection.total) * 100);
  const rewardCard = collection.cards.find((card) => card.cardId === rewardCardId) ?? defaultRareCard;
  const rewardOpened = Boolean(dailyReward?.openedAt);
  const rewardReady = Boolean(dailyReward?.anonId === owner && dailyReward.dailyKey === day && dailyReward.assignedCardId);
  const copy = rewardCopy[language];
  const rewardStatus = !rewardReady ? copy.preparing
    : rewardOpened && rewardCard.unlocked && !saveError && dailyReward?.syncStatus === "conflict" ? copy.conflict
    : rewardOpened && rewardCard.unlocked && !saveError && dailyReward?.syncStatus === "pending" ? copy.pending
    : undefined;

  useEffect(() => {
    let mounted = true;
    const update = () => {
      if (!mounted || activeDay.current !== day || activeOwner.current !== owner) return;
      const receipt = getCachedDailyReceipt("collection-rare-reward", { anonId: owner, dailyKey: day });
      if (receipt) setDailyReward(receipt);
    };
    setDailyReward(getCachedDailyReceipt("collection-rare-reward", { anonId: owner, dailyKey: day }));
    setSelectedRareCardId(fallbackReward.cardId);
    setRareCardActivation(null);
    setSaveError(false);
    const unsubscribe = subscribeToDailyReceiptFallbacks(update);
    getOrCreateDailyReceipt("collection-rare-reward", {
      anonId: owner, dailyKey: day, fallbackAssignedCardId: fallbackReward.cardId,
    }).then((receipt) => {
      if (!mounted || activeDay.current !== day || activeOwner.current !== owner) return;
      setDailyReward(receipt);
      // An old grid activation must never apply to a later assignment.
      setRareCardActivation(null);
      if (receipt.assignedCardId) setSelectedRareCardId(receipt.assignedCardId);
      if (!receipt.historyExcluded && receipt.openedAt && receipt.assignedCardId && !wasDailyHistoryCleared(owner, day)) {
        setSaveError(!saveLocalCollectionUnlock(receipt.assignedCardId, "reward", owner));
      }
    });
    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [fallbackReward.cardId, day, owner]);

  function unlockRareCard(cardId: string): boolean {
    if (!rewardReady || cardId !== rewardCardId || activeDay.current !== day || activeOwner.current !== owner) return false;
    const syncing = openDailyReceipt("collection-rare-reward", {
      anonId: owner, dailyKey: day, fallbackAssignedCardId: cardId,
    });
    // Collection freezes its accepted local opening synchronously, before sync.
    const openedReward = getCachedDailyReceipt("collection-rare-reward", { anonId: owner, dailyKey: day });
    if (!openedReward?.openedAt || openedReward.assignedCardId !== cardId) return false;
    setDailyReward(openedReward);
    setSaveError(!saveLocalCollectionUnlock(cardId, "reward", owner));
    void syncing.then((receipt) => {
      if (mounted.current && activeDay.current === day && activeOwner.current === owner
        && receipt.anonId === owner && receipt.dailyKey === day && receipt.assignedCardId === cardId) setDailyReward(receipt);
    });
    return true;
  }

  function retryLocalSave() {
    if (rewardReady && rewardOpened) setSaveError(!saveLocalCollectionUnlock(rewardCardId, "reward", owner));
  }

  function selectRareCard(cardId: string) {
    const card = collection.cards.find((candidate) => candidate.cardId === cardId);
    if (!card?.rare || (!card.unlocked && (!rewardReady || cardId !== rewardCardId))) return;
    setSelectedRareCardId(cardId);
    setRareCardActivation({ owner, day, cardId, key: ++activationKey.current });
  }

  return (
    <AppScreen>
      <SpaceNavigation />
      {saveError && <button type="button" onClick={retryLocalSave} className="min-h-11 text-sm">{t("quality.saveRetry")}</button>}
      <header className="mb-7 flex flex-col gap-4">
        <div className="min-w-0">
          <p className="hint-readable-text font-sans text-[11px] font-black uppercase tracking-[0.24em]" style={{ color: "var(--hint-readable-gold)" }}><LocalizedText text={" Collection "} /></p>
          <h1 className="mt-2 font-serif text-[30px] leading-none" style={{ color: GLASS.text }}><LocalizedText text={" Your deck memory "} /></h1>
          <p className="hint-readable-text mt-3 max-w-xl font-sans text-[13px] leading-relaxed" style={{ color: "var(--hint-readable-copy)" }}><LocalizedText text={" Cards enter the collection when they appear in Daily or the Tarot Room. Tonight's rare reward is assigned once and stays open after you unlock it. "} /></p>
        </div>
        <Link
          href="/app/tarot"
          className="hint-tap-sparkle inline-flex min-h-11 w-full items-center justify-center rounded-full border px-5 py-2.5 text-center font-sans text-[13px] font-black"
          style={{
            color: "var(--hint-text)",
            background: "color-mix(in srgb, var(--hint-surface-soft) 86%, transparent)",
            borderColor: "color-mix(in srgb, var(--hint-gold, #cba866) 34%, var(--hint-border))",
          boxShadow: "inset 0 1px 0 rgba(255,255,255,0.22), 0 10px 24px color-mix(in srgb, var(--hint-gold, #cba866) 10%, transparent)",
          }}
        ><LocalizedText text={" Draw in Tarot Room "} /></Link>
      </header>

      <RareCardUnlock
        key={`${owner}-${day}-${selectedRareCard.cardId}`}
        card={selectedRareCardId === rewardCardId ? rewardCard : selectedRareCard}
        autoUnlockKey={rareCardActivation?.owner === owner && rareCardActivation.day === day && rareCardActivation.cardId === selectedRareCard.cardId ? rareCardActivation.key : 0}
        onUnlock={unlockRareCard}
        canUnlock={rewardReady && selectedRareCardId === rewardCardId}
        statusMessage={selectedRareCardId === rewardCardId ? rewardStatus : undefined}
        rewardOpened={selectedRareCardId === rewardCardId ? rewardOpened : selectedRareCard.unlocked}
        lockedMessage={
          selectedRareCardId === rewardCardId
            ? t("quality.collectionReward").replace("{date}", formatDate(dailyReward?.expiresAt ?? fallbackReward.expiresAt))
            : "Unlocked cards can replay the moment. Locked rare cards wait for their own daily reward."
        }
      />

      <GlassPanel className="mb-7 mt-8 hint-shimmer-border">
        <div className="grid gap-5">
          <div>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <SectionLabel><LocalizedText text={"Progress"} /></SectionLabel>
                <p className="mt-2 font-serif text-[42px] leading-none" style={{ color: GLASS.text }}>
                  {collection.unlocked}
                  <span className="text-[22px]" style={{ color: GLASS.faint }}> / {collection.total}</span>
                </p>
              </div>
              <span className="hint-status-pill rounded-full border px-3 py-1.5 font-sans text-[11px] font-black uppercase tracking-[0.14em]" style={{ color: ACCENT.aqua }}>
                {collection.rareUnlocked}<LocalizedText text={" rare "} /></span>
            </div>
            <div className="mt-5 h-2 overflow-hidden rounded-full" style={{ background: "color-mix(in srgb, var(--hint-border) 64%, transparent)" }}>
              <div className="h-full rounded-full" style={{ width: `${progress}%`, background: `linear-gradient(90deg, ${ACCENT.gold}, var(--hint-rose, #cba6c4), ${ACCENT.aqua})` }} />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {(collection.recent.length ? collection.recent : collection.cards.slice(0, 6)).map((card) => (
              <div key={card.cardId} className="relative aspect-[46/71]">
                <CollectionCardTile card={card} compact rewardPending={card.cardId === rewardCardId && !rewardOpened} />
              </div>
            ))}
          </div>
        </div>
      </GlassPanel>

      <section className="mt-8">
        <SectionLabel><LocalizedText text={"All cards"} /></SectionLabel>
        <div className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-4">
          {collection.cards.map((card) => (
            <article key={card.cardId} className="min-w-0">
              <button
                type="button"
                disabled={!card.rare || (!card.unlocked && (!rewardReady || card.cardId !== rewardCardId))}
                onClick={() => selectRareCard(card.cardId)}
                className="hint-tap-sparkle block w-full rounded-[14px] text-left disabled:cursor-default disabled:opacity-70"
                aria-label={
                  card.rare
                    ? card.cardId === rewardCardId
                      ? t("quality.openRare").replace("{card}", card.name)
                      : card.unlocked
                        ? t("quality.replayRare").replace("{card}", card.name)
                        : t("quality.lockedCard").replace("{card}", card.name)
                    : card.name
                }
              >
                <div className="relative aspect-[46/71] transition-transform enabled:hover:-translate-y-0.5">
                <CollectionCardTile card={card} rewardPending={card.cardId === rewardCardId && !rewardOpened} />
                {card.rare && card.unlocked ? (
                  <span className="absolute left-1.5 top-1.5 grid size-6 place-items-center rounded-full" style={{ background: "var(--hint-special-action-bg)", color: "var(--hint-special-action-text)" }}>
                    <Sparkles size={12} />
                  </span>
                ) : null}
                {card.rare && !card.unlocked ? (
                  <span className="absolute left-1.5 top-1.5 grid size-6 place-items-center rounded-full border" style={{ borderColor: "color-mix(in srgb, var(--hint-gold, #cba866) 45%, var(--hint-border))", color: ACCENT.gold, background: "color-mix(in srgb, var(--hint-surface) 62%, transparent)" }}>
                    <Sparkles size={12} />
                  </span>
                ) : null}
                {card.cardId === rewardCardId && !rewardOpened ? (
                  <span className="absolute bottom-1.5 left-1.5 right-1.5 break-words rounded-full px-1.5 py-1 text-center font-sans text-[11px] font-black uppercase tracking-[0.08em]" style={{ background: "var(--hint-readable-action-bg)", color: "var(--hint-special-action-text)" }}><LocalizedText text={" Today "} /></span>
                ) : null}
                </div>
              </button>
              <p className="mt-2 break-words font-serif text-[12px]" style={{ color: card.unlocked ? GLASS.text : GLASS.faint }}>
                <LocalizedText text={card.unlocked ? card.name : "Locked"} />
              </p>
              <p className="mt-0.5 break-words font-sans text-[11px] uppercase tracking-[0.12em]" style={{ color: GLASS.faint }}>
                {formatDate(card.lastSeenAt)}
              </p>
            </article>
          ))}
        </div>
      </section>
    </AppScreen>
  );
}
