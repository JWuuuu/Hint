import { accessIssue, DeviceAccessNotice } from "../../components/app/DeviceAccessNotice";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { BookOpen, Check, RefreshCw } from "lucide-react";
import { ACCENT, GLASS } from "../hold/atmosphere";
import { AppScreen, ScreenHeader, GlassPanel, SectionLabel } from "../../components/app/AppChrome";
import { JournalSigil } from "../home/data/sigils";
import {
  listJournalEntries,
  createJournalEntry,
  useListJournalEntries,
  useCreateJournalEntry,
  getListJournalEntriesQueryKey,
  type JournalEntry,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { getAnonId } from "../../lib/identity";
import { useLanguage } from "../../lib/i18n";
import { historyClearVersion } from "../../lib/clearHistory";
import { triggerFeedback } from "../../lib/feedback";
import { addNativeAppStateListener } from "../../lib/mobile/appLifecycle";
import { clearSavedJournalDraft, EMPTY_JOURNAL_DRAFT, readJournalDraftRecord, writeJournalDraftRecord, type JournalDraft, type JournalSubmission } from "./journalDraft";
import { markRoomVisitStarted, roomVisitWasClosed } from "../../components/app/roomVisits";
import { useRoomVisit } from "../../components/app/RoomVisitBoundary";
import { roomResumeText } from "../../components/app/roomResumeCopy";
import "./journal.css";

const MOODS = ["tender", "lighter", "heavy", "still", "hopeful"] as const;

// A waking host can return an HTML page with status 200. Validate before
// React Query replaces cached pages or a save can clear the local draft.
function isJournalEntry(value: unknown): value is JournalEntry {
  if (!value || typeof value !== "object") return false;
  const entry = value as Partial<JournalEntry>;
  return typeof entry.id === "string" && entry.id.trim() !== ""
    && typeof entry.anonId === "string" && entry.anonId !== ""
    && typeof entry.body === "string" && entry.body !== ""
    && typeof entry.createdAt === "string" && Number.isFinite(Date.parse(entry.createdAt))
    && (entry.title == null || typeof entry.title === "string")
    && (entry.mood == null || typeof entry.mood === "string");
}

// An explicit save may finish after a brief background/return. Remember that
// interruption independently of the data-save guards so it cannot replay a cue.
function useJournalSaveFeedback() {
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
      if (disposed) void listener();
      else remove = listener;
    }).catch(() => { /* Browser visibility and shared feedback policy still apply. */ });
    return () => {
      disposed = true; current.mounted = false; current.epoch++;
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", show);
      void remove?.();
    };
  }, []);
  const eligible = () => scope.current.mounted && scope.current.nativeActive && !scope.current.pageHidden && document.visibilityState !== "hidden";
  return {
    capture: () => eligible() ? scope.current.epoch : null,
    success(epoch: number | null) {
      if (epoch !== null && epoch === scope.current.epoch && eligible()) triggerFeedback("success");
    },
  };
}

function formatDate(iso: string, language: string, todayLabel: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  if (date.toDateString() === new Date().toDateString()) return todayLabel;
  return date.toLocaleDateString(language, {
    month: "short", day: "numeric",
    ...(date.getFullYear() !== new Date().getFullYear() ? { year: "numeric" as const } : {}),
  });
}

function rejectedSubmission(error: unknown) {
  const response = error as { status?: number; data?: { code?: string } } | null;
  if (response?.status !== 409) return null;
  if (response.data?.code === "HISTORY_CLEARED") return "journal.saveCleared";
  if (response.data?.code === "IDEMPOTENCY_CONFLICT") return "journal.saveConflict";
  return null;
}

function subscribeClear(listener: () => void) {
  window.addEventListener("storage", listener);
  return () => window.removeEventListener("storage", listener);
}

export function JournalView() {
  const anonId = getAnonId();
  const queryClient = useQueryClient();
  // A late read or a remount must never reuse pages from before Clear History.
  const version = useSyncExternalStore(subscribeClear, () => historyClearVersion(anonId), () => "");
  const queryKey = [...getListJournalEntriesQueryKey({ anonId }), version];
  const { data, isLoading, isError, error, isFetching, refetch } = useListJournalEntries({ anonId }, { query: {
    queryKey, retry: false, networkMode: "always",
    queryFn: async ({ signal }) => {
      const pages = await listJournalEntries({ anonId }, { signal });
      if (!Array.isArray(pages) || !pages.every(isJournalEntry)) throw new Error("Invalid journal history");
      return pages;
    },
  } });
  const [entry] = useState(() => ({ fresh: roomVisitWasClosed("journal"), record: readJournalDraftRecord(anonId) }));
  const [draft, setDraft] = useState(() => entry.fresh ? { ...EMPTY_JOURNAL_DRAFT } : entry.record.draft);
  const draftRevision = useRef(entry.fresh ? null : entry.record.revision);
  const draftSubmission = useRef<JournalSubmission | undefined>(entry.fresh ? undefined : entry.record.submission);
  const [recoverableDraft, setRecoverableDraft] = useState<JournalDraft | null>(entry.fresh ? entry.record.draft : null);
  const [draftStored, setDraftStored] = useState(entry.record.storageFailed !== true);
  const [saved, setSaved] = useState(false);
  const saving = useRef(false);
  const saveGeneration = useRef(0);
  const feedback = useJournalSaveFeedback();
  const { t, language } = useLanguage();
  const { title, body, mood } = draft;
  const hasDraft = Boolean(title || body || mood);

  const createMutation = useCreateJournalEntry({ mutation: {
    // Finish the explicit attempt offline instead of freezing the editor and
    // queuing a private page for automatic submission on reconnect.
    retry: false, networkMode: "always",
    mutationFn: async ({ data }) => {
      const page = await createJournalEntry(data);
      // The server uses the authenticated device owner in place of the local ID.
      if (!isJournalEntry(page) || page.body !== data.body
        || (page.title ?? undefined) !== data.title || (page.mood ?? undefined) !== data.mood) {
        throw new Error("Journal save was not confirmed");
      }
      return page;
    },
  } });
  useRoomVisit({ room: "journal", hasProgress: hasDraft || createMutation.isPending, onLeave: () => { saveGeneration.current++; saving.current = false; } });
  const draftVersion = useRef(version);
  function syncClear() {
    const nextVersion = historyClearVersion(anonId);
    if (nextVersion === draftVersion.current) return false;
    draftVersion.current = nextVersion;
    saveGeneration.current++;
    saving.current = false;
    const stored = readJournalDraftRecord(anonId);
    setDraft(stored.draft);
    draftRevision.current = stored.revision;
    setRecoverableDraft(null);
    draftSubmission.current = stored.submission;
    setSaved(false);
    setDraftStored(stored.storageFailed !== true);
    createMutation.reset();
    return true;
  }

  useEffect(() => {
    draftVersion.current = historyClearVersion(anonId);
    const stored = readJournalDraftRecord(anonId);
    const fresh = roomVisitWasClosed("journal");
    setDraft(fresh ? { ...EMPTY_JOURNAL_DRAFT } : stored.draft);
    draftRevision.current = fresh ? null : stored.revision;
    draftSubmission.current = fresh ? undefined : stored.submission;
    setRecoverableDraft(fresh ? stored.draft : null);
    setSaved(false);
    setDraftStored(stored.storageFailed !== true);
    saving.current = false;
    createMutation.reset();
    window.addEventListener("storage", syncClear);
    return () => { saveGeneration.current++; window.removeEventListener("storage", syncClear); };
  }, [anonId, createMutation.reset]);

  function updateDraft(patch: Partial<JournalDraft>) {
    if (syncClear()) return;
    const next = { ...draft, ...patch };
    markRoomVisitStarted("journal"); setRecoverableDraft(null);
    setDraft(next);
    const result = writeJournalDraftRecord(anonId, next);
    draftRevision.current = result.revision;
    draftSubmission.current = result.submission;
    setDraftStored(result.saved);
    setSaved(false);
    createMutation.reset();
  }

  const rejection = rejectedSubmission(createMutation.error);

  async function handleSave() {
    if (syncClear() || rejection || !body.trim() || body.length > 8000 || title.length > 200 || saving.current) return;
    saving.current = true;
    const feedbackEpoch = feedback.capture();
    setSaved(false);
    const submitted = { ...draft };
    // Upgrade legacy drafts once, before sending. Retries and restored drafts
    // reuse the original timestamp/key even when the first response was lost.
    if (!draftSubmission.current) {
      const prepared = writeJournalDraftRecord(anonId, submitted);
      draftRevision.current = prepared.revision;
      draftSubmission.current = prepared.submission;
      setDraftStored(prepared.saved);
    }
    const submission = draftSubmission.current;
    const submittedRevision = draftRevision.current;
    const generation = ++saveGeneration.current;
    const clearVersion = historyClearVersion(anonId);
    const current = () => generation === saveGeneration.current && getAnonId() === anonId && historyClearVersion(anonId) === clearVersion;
    try {
      const entry = await createMutation.mutateAsync({ data: {
        anonId, title: submitted.title.trim() || undefined, body: submitted.body.trim(), mood: submitted.mood ?? undefined, ...submission,
      } });
      // Navigation does not undo a confirmed server save. Remove only its exact
      // draft, even after unmount, so returning cannot accidentally submit it twice.
      const draftCleared = historyClearVersion(anonId) === clearVersion ? clearSavedJournalDraft(anonId, submitted, submittedRevision) : true;
      if (!current()) return;
      // A late success must not put cleared history or another identity's entry
      // back into the cache. Recheck after cancellation's asynchronous boundary.
      await queryClient.cancelQueries({ queryKey });
      if (!current()) return;
      queryClient.setQueryData<JournalEntry[]>(queryKey, (previous = []) => [entry, ...previous.filter((item) => item.id !== entry.id)]);
      void queryClient.invalidateQueries({ queryKey });
      if (draftRevision.current !== submittedRevision) return;
      setDraftStored(draftCleared);
      setDraft({ ...EMPTY_JOURNAL_DRAFT });
      draftRevision.current = null;
      draftSubmission.current = undefined;
      setSaved(true);
      // This continuation runs once for the explicit accepted submit, after all
      // async/current-draft checks. A muted milestone is never queued for replay.
      feedback.success(feedbackEpoch);
    } catch {
      // Keep the full draft for a deliberate retry; the mutation exposes the error.
    } finally {
      if (generation === saveGeneration.current) saving.current = false;
    }
  }

  const entries = data ?? [];
  const loadIssue = accessIssue(error);
  const saveIssue = accessIssue(createMutation.error);
  return (
    <AppScreen layout="journal">
      <div className="hint-journal">
        <ScreenHeader
          eyebrow={t("journal.eyebrow")}
          title={t("journal.title")}
          subtitle={t("journal.subtitle")}
          sigil={JournalSigil}
          backHref="/app/rooms"
          backLabel={t("nav.rooms")}
        />
        {recoverableDraft && Boolean(recoverableDraft.title || recoverableDraft.body || recoverableDraft.mood) && <div className="journal-notice mb-4">
          <p>{roomResumeText(language, "draftReady")}</p>
          <button type="button" className="min-h-11 py-2 text-left underline" onClick={() => {
            const stored = readJournalDraftRecord(anonId);
            markRoomVisitStarted("journal"); setDraft(stored.draft); draftRevision.current = stored.revision;
            draftSubmission.current = stored.submission;
            setRecoverableDraft(null); setDraftStored(stored.storageFailed !== true); setSaved(false);
          }}>{roomResumeText(language, "restoreDraft")}</button>
        </div>}
        <GlassPanel hero className="mb-6">
          <form onSubmit={(event) => { event.preventDefault(); void handleSave(); }} aria-label={t("journal.title")}>
            <div className="journal-prompt">
              <p className="font-sans text-[10px] font-bold uppercase tracking-[0.2em]" style={{ color: ACCENT.aqua }}>
                {t("journal.promptLabel")}
              </p>
              <p className="mt-2 font-serif text-[20px] leading-snug" style={{ color: GLASS.text }}>
                {t("journal.prompt")}
              </p>
            </div>
            <fieldset disabled={createMutation.isPending} className="min-w-0 border-0 p-0">
              <label htmlFor="journal-title" className="journal-label">{t("journal.titleLabel")}</label>
              <input
                id="journal-title" type="text" value={title} maxLength={200}
                onChange={(event) => updateDraft({ title: event.target.value })}
                placeholder={t("journal.titlePlaceholder")}
                className="journal-input mb-4" data-testid="input-journal-title"
              />
              <label htmlFor="journal-body" className="journal-label">{t("journal.bodyLabel")}</label>
              <textarea
                id="journal-body" value={body} maxLength={8000}
                onChange={(event) => updateDraft({ body: event.target.value })}
                placeholder={t("journal.bodyPlaceholder")}
                aria-describedby="journal-count"
                className="journal-input journal-body" data-testid="input-journal-body"
              />
              <p id="journal-count" className="mt-1 text-right font-sans text-[11px] tabular-nums" style={{ color: GLASS.muted }}>
                {body.length.toLocaleString(language)} / {(8000).toLocaleString(language)}
              </p>
              <fieldset className="mt-3 min-w-0 border-0 p-0">
                <legend className="journal-label">{t("journal.moodLabel")}</legend>
                <div className="flex flex-wrap gap-2">
                  {MOODS.map((id) => (
                    <button key={id} type="button" aria-pressed={mood === id}
                      onClick={() => updateDraft({ mood: mood === id ? null : id })}
                      className="journal-mood" data-testid={`mood-${id}`}>
                      {t(`journal.mood.${id}`)}
                    </button>
                  ))}
                </div>
              </fieldset>
              <button type="submit" disabled={!!rejection || !body.trim() || body.length > 8000 || title.length > 200 || createMutation.isPending}
                className="journal-save" data-testid="button-save-journal">
                {createMutation.isPending ? t("profile.keeping") : t("journal.keep")}
              </button>
            </fieldset>
            <div className="mt-3 font-sans text-[12px] leading-relaxed" aria-live="polite" role="status">
              {saved ? <p className="flex items-center justify-center gap-2" style={{ color: ACCENT.aqua }}><Check size={15} aria-hidden />{t("journal.saved")}</p> : null}
              {hasDraft && draftStored ? <p style={{ color: GLASS.muted }}>{t("journal.draftSaved")}</p> : null}
              {!draftStored ? <p style={{ color: GLASS.text }}>{t("journal.draftUnavailable")}</p> : null}
            </div>
            {createMutation.isError ? <p role="alert" className="journal-notice mt-3">{saveIssue ? <DeviceAccessNotice issue={saveIssue} /> : t(rejection ?? "journal.saveError")}</p> : null}
          </form>
        </GlassPanel>

        <section className="mb-6" aria-label={t("journal.past")}>
          <SectionLabel>{t("journal.past")}</SectionLabel>
          {isError && (!saveIssue || saveIssue !== loadIssue) ? (
            <div className="journal-notice mb-3" role="alert">
              {loadIssue ? <DeviceAccessNotice issue={loadIssue} /> : <>
                <p>{t("journal.loadError")}</p>
                <button type="button" onClick={() => void refetch()} disabled={isFetching} className="journal-retry">
                  <RefreshCw size={14} aria-hidden />{isFetching ? t("journal.loading") : t("journal.retry")}
                </button>
              </>}
            </div>
          ) : null}
          {isLoading ? (
            <p role="status" className="py-6 text-center font-sans text-[13px]" style={{ color: GLASS.muted }}>{t("journal.loading")}</p>
          ) : entries.length === 0 && !isError ? (
            <GlassPanel>
              <BookOpen size={24} className="mx-auto mb-3" style={{ color: ACCENT.aqua }} aria-hidden />
              <p className="text-center font-sans text-[13px] leading-relaxed" style={{ color: GLASS.muted }}>{t("journal.empty")}</p>
            </GlassPanel>
          ) : (
            <div className="flex flex-col gap-3">
              {entries.map((entry) => (
                <article key={entry.id} className="journal-entry">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <time dateTime={entry.createdAt} className="font-sans text-[11px]" style={{ color: GLASS.muted }}>
                      {formatDate(entry.createdAt, language, t("readings.today"))}
                    </time>
                    {entry.mood ? <span className="journal-mood-tag">{MOODS.some((id) => id === entry.mood) ? t(`journal.mood.${entry.mood}`) : entry.mood}</span> : null}
                  </div>
                  <h2 className="mb-2 break-words font-serif text-[22px] leading-tight" style={{ color: GLASS.text }}>{entry.title || t("journal.untitled")}</h2>
                  <p className="whitespace-pre-wrap font-sans text-[14px] leading-relaxed [overflow-wrap:anywhere]" style={{ color: GLASS.muted }}>{entry.body}</p>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </AppScreen>
  );
}
