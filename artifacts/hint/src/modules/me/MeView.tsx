import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import type { Profile } from "@workspace/api-client-react";
import { AppScreen, SpaceNavigation } from "../../components/app/AppChrome";
import { useProfile } from "../../lib/useProfile";
import { ProfileForm } from "../../components/app/ProfileForm";
import { ProfileCard, type SkySigns } from "./components/ProfileCard";
import { SettingsList } from "./components/SettingsList";
import { LetterClose } from "./components/Postscript";
import { StoragePanel } from "./components/StoragePanel";
import { ServicesPanel } from "./components/ServicesPanel";
import { useLanguage } from "../../lib/i18n";
import { useMotionPolicy } from "../../lib/motionPolicy";
import { ME_COPY } from "./meCopy";
import { PracticeLedger, type KeptLetter } from "./components/PracticeLedger";
import { practiceRhythm, type PracticeEntry } from "./utils";
import { getAnonId } from "../../lib/identity";
import { verifiedBirthProfile } from "../../lib/astro/verifiedBirthChart";
import { readChart } from "../astrology/chartState";
import { listLocalTarotReadings, subscribeToLocalTarotReadings } from "../readings/localTarotReadings";
import { listLocalDailyReadings, subscribeToLocalDailyReadings } from "../readings/localDailyReadings";
import { readPersonalityResults } from "../features/personalityProgress";
import { clearHelpReturn, helpReturnTarget } from "./helpReturn";
import "./me.css";

type Practice = { entries: PracticeEntry[]; letters: KeptLetter[]; personality: string | null };
type View = "home" | "edit" | "storage" | "services";
/** Each inner page: the title that takes focus on arrival, and the control that gets it back. */
const INNER_PAGE: Record<Exclude<View, "home">, { title: string; opener: string }> = {
  edit: { title: "#me-edit-heading", opener: '[data-testid="button-edit-profile"]' },
  storage: { title: "#me-storage-heading", opener: '[data-testid="button-open-storage"]' },
  services: { title: "#me-services-heading", opener: '[data-testid="button-open-services"]' },
};

function attempt<T>(read: () => T, fallback: T): T {
  try { return read(); } catch { return fallback; }
}

const REVEAL_KEY = "hint.me.letterRevealed";

/** The newest letters first; the page shows the top one and the edges of two more. */
const newestFirst = <T extends { createdAt: string }>(items: T[], limit: number): T[] =>
  [...items].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, limit);

/** Everything the page summarises, read from this device's saved history. */
function readPractice(): Practice {
  const owner = getAnonId();
  const tarot = attempt(() => listLocalTarotReadings(owner), []);
  const daily = attempt(() => listLocalDailyReadings(owner), []);
  const entries = [
    ...tarot.map(({ id, createdAt }) => ({ id, createdAt })),
    ...daily.map(({ id, createdAt }) => ({ id: `daily:${id}`, createdAt })),
  ];
  const letters: KeptLetter[] = [
    ...tarot.map(reading => ({
      kind: "tarot" as const, createdAt: reading.createdAt, question: reading.question, spreadLabel: reading.spreadLabel,
      cards: reading.cards.map(card => ({ cardId: card.cardId, name: card.name, reversed: card.orientation === "reversed" })),
    })),
    ...daily.map(reading => ({
      kind: "daily" as const, createdAt: reading.createdAt,
      cards: [{ cardId: reading.cardId, name: reading.cardName, reversed: false }],
    })),
  ].filter(letter => Number.isFinite(Date.parse(letter.createdAt)));
  const personality = attempt(() => readPersonalityResults(owner).at(-1)?.result ?? null, null);
  return { entries, letters: newestFirst(letters, 3), personality };
}

/** Sun, Moon and Rising only from a chart the app already calculated and cached. */
function readSigns(profile: Profile | null): SkySigns | null {
  if (!profile?.birthDate) return null;
  const owner = getAnonId();
  const birth = verifiedBirthProfile(owner, {
    name: profile.name, birthDate: profile.birthDate, birthTime: profile.birthTime, birthPlace: profile.birthPlace,
    latitude: profile.latitude ?? undefined, longitude: profile.longitude ?? undefined,
    timezone: profile.timezone ?? undefined, timezoneOffset: profile.timezoneOffset ?? undefined,
  });
  const chart = birth ? readChart(owner, birth) : null;
  return chart?.sunSign ? { sun: chart.sunSign, moon: chart.moonSign, rising: chart.risingSign } : null;
}

/**
 * A personal page: the envelope addressed to you, postmarked with the days you
 * came back; the letters you kept; then the everyday choices, your data and
 * help as plain groups, and a sign-off. Device plumbing lives one step away.
 */
export function MeView() {
  const { profile, saveProfile, isSaving, storageStatus } = useProfile();
  const [view, setView] = useState<View>("home");
  const { language, t } = useLanguage();
  const copy = ME_COPY[language];
  const { reduced, pageVisible } = useMotionPolicy();
  const container = useRef<HTMLDivElement>(null);
  const previousView = useRef<View>("home");
  const editSession = useRef(0);
  const editRevision = useRef(0);
  const [practice, setPractice] = useState(readPractice);
  const signs = useMemo(() => attempt(() => readSigns(profile), null), [profile, practice]);
  const rhythm = useMemo(() => practiceRhythm(practice.entries), [practice]);
  // The letter rises and its constellation draws in once per app session.
  const [reveal] = useState(() => !reduced && !attempt(() => sessionStorage.getItem(REVEAL_KEY) === "1", true));
  useEffect(() => { if (reveal) attempt(() => sessionStorage.setItem(REVEAL_KEY, "1"), undefined); }, [reveal]);

  useEffect(() => {
    const sync = () => setPractice(readPractice());
    const stopTarot = subscribeToLocalTarotReadings(sync);
    const stopDaily = subscribeToLocalDailyReadings(sync);
    window.addEventListener("storage", sync);
    return () => { stopTarot(); stopDaily(); window.removeEventListener("storage", sync); };
  }, []);

  useEffect(() => {
    const root = container.current;
    if (view !== "home") {
      root?.querySelector<HTMLElement>(INNER_PAGE[view].title)?.focus();
      root?.closest(".hint-app-scroll")?.scrollTo?.({ top: 0, behavior: "instant" });
    } else if (previousView.current !== "home") {
      root?.querySelector<HTMLElement>(INNER_PAGE[previousView.current].opener)?.focus();
    }
    previousView.current = view;
  }, [view]);

  // Back from a help page: land on the row that opened it instead of the top
  // of the page. Two frames later, so the shell's scroll reset has finished
  // and the page that was left has recorded which one it was.
  useEffect(() => {
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => {
        const id = helpReturnTarget();
        if (!id) return;
        clearHelpReturn();
        const row = container.current?.querySelector<HTMLElement>(`[data-help-row="${id}"]`);
        row?.scrollIntoView?.({ block: "center", behavior: "instant" });
        row?.focus({ preventScroll: true });
      });
    });
    return () => { cancelAnimationFrame(first); cancelAnimationFrame(second); };
  }, []);

  function beginEditing() {
    editSession.current += 1;
    editRevision.current = 0;
    setView("edit");
  }

  function finishEditing() {
    editSession.current += 1;
    setView("home");
  }

  async function handleSave(input: Parameters<typeof saveProfile>[0]) {
    const session = editSession.current;
    const revision = editRevision.current;
    await saveProfile(input);
    // The saved version must not dismiss a reopened editor or newer unsaved text.
    if (session === editSession.current && revision === editRevision.current) finishEditing();
  }

  return <AppScreen>
    <div ref={container} className="me-page" data-reduced-motion={reduced} data-motion-paused={!pageVisible}>
      {view === "edit" ? <section className="me-edit-page" aria-labelledby="me-edit-heading">
        <button type="button" onClick={finishEditing} className="me-back"><ArrowLeft size={17} aria-hidden="true" />{copy.back}</button>
        <header className="me-heading"><p className="me-kicker">{copy.localProfile}</p><h1 id="me-edit-heading" tabIndex={-1}>{t("me.editProfile")}</h1><p>{copy.editIntro}</p></header>
        <div className="me-surface me-form" onChangeCapture={() => { editRevision.current += 1; }}><ProfileForm initial={profile} submitLabel={t("me.saveChanges")} onSubmit={handleSave} isSaving={isSaving} onCancel={finishEditing} /></div>
      </section> : view === "storage" ? <StoragePanel onBack={() => setView("home")} />
        : view === "services" ? <ServicesPanel onBack={() => setView("home")} /> : <>
        <SpaceNavigation />
        <header className="me-heading"><h1>{copy.title}</h1></header>
        <ProfileCard profile={profile} onEdit={beginEditing} signs={signs} rhythm={practice.entries.length ? rhythm : null} reveal={reveal} />
        <PracticeLedger entries={practice.entries} letters={practice.letters} personality={practice.personality} />
        <div id="me-settings" className="scroll-mt-6"><SettingsList /></div>
        <LetterClose onOpenStorage={() => setView("storage")} onOpenServices={() => setView("services")} storageStatus={storageStatus} />
      </>}
    </div>
  </AppScreen>;
}
