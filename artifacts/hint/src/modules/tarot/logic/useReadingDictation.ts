import { useCallback, useEffect, useRef, useState } from "react";
import { startHintSpeechRecognition, type HintSpeechSession } from "../../../lib/speechRecognition";
import { addNativeAppStateListener } from "../../../lib/mobile/appLifecycle";
import type { HintLanguage } from "../../../lib/i18n";
import { isSpeechLevel } from "../../../lib/voiceLevel";

/** Listening ends by itself after this much quiet; Confirm and Cancel end it sooner. */
export const SILENCE_LIMIT_MS = 60_000;
/** A noisy room can never look quiet, so one turn also has a hard ceiling. */
export const LISTENING_LIMIT_MS = 5 * 60_000;

export function useReadingDictation({ draft, onDraft, onComplete, language, t }: {
  draft: string;
  onDraft: (text: string) => void;
  onComplete: (text: string) => void;
  language: HintLanguage;
  t: (key: string) => string;
}) {
  const [status, setStatus] = useState<"idle" | "starting" | "listening" | "processing">("idle");
  const [notice, setNotice] = useState<string | null>(null);
  const controller = useRef<AbortController | null>(null);
  const session = useRef<HintSpeechSession | null>(null);
  const silence = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ceiling = useRef<ReturnType<typeof setTimeout> | null>(null);
  const submitOnEnd = useRef(true);
  const stopping = useRef(false);
  // The turn in progress: how to finish it, and the draft as it was before it began.
  const turn = useRef<{ finish: () => void; prefix: string } | null>(null);
  const levelListeners = useRef(new Set<(level: number) => void>());
  const subscribeLevel = useCallback((listener: (level: number) => void) => {
    levelListeners.current.add(listener);
    return () => { levelListeners.current.delete(listener); };
  }, []);
  const latest = useRef({ onDraft, onComplete });
  latest.current = { onDraft, onComplete };

  const stop = useCallback(() => {
    if (silence.current) clearTimeout(silence.current);
    if (ceiling.current) clearTimeout(ceiling.current);
    turn.current = null;
    const activeSession = session.current;
    session.current = null;
    controller.current?.abort();
    controller.current = null;
    void activeSession?.cancel();
    setStatus("idle");
  }, []);

  useEffect(() => {
    const onVisibility = () => { if (document.hidden) stop(); };
    document.addEventListener("visibilitychange", onVisibility);
    const removeNative = addNativeAppStateListener((active) => { if (!active) stop(); }).catch(() => async () => undefined);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      void removeNative.then(remove => remove()).catch(() => undefined);
      if (silence.current) clearTimeout(silence.current);
      if (ceiling.current) clearTimeout(ceiling.current);
      controller.current?.abort();
      void session.current?.cancel();
      session.current = null;
    };
  }, [stop]);

  async function start() {
    if (controller.current) {
      if (session.current && status === "listening") {
        // A manual stop keeps the finished words in the editable draft.
        submitOnEnd.current = false;
        const stoppingRequest = controller.current;
        await session.current.stop();
        if (controller.current === stoppingRequest) stop();
      }
      else stop();
      return;
    }
    const request = new AbortController();
    controller.current = request;
    submitOnEnd.current = true;
    const prefix = draft.trimEnd();
    const current = () => controller.current === request && !request.signal.aborted;
    const locale = { en: "en-US", zh: "zh-CN", es: "es-ES", ja: "ja-JP", ko: "ko-KR" }[language];
    let ended = false;
    let transcript = "";
    const finish = () => {
      if (!current() || ended) return;
      ended = true;
      const text = transcript.trim();
      stop();
      if (text && submitOnEnd.current && !document.hidden) latest.current.onComplete([prefix, text].filter(Boolean).join(" "));
    };
    // Quiet for a minute ends the turn and keeps the words, the same as Confirm.
    const waitForQuiet = () => {
      if (silence.current) clearTimeout(silence.current);
      silence.current = setTimeout(() => { void confirm(); }, SILENCE_LIMIT_MS);
    };
    turn.current = { finish, prefix };
    setNotice(null);
    setStatus("starting");
    silence.current = setTimeout(() => {
      if (!current() || ended) return;
      ended = true;
      stop();
      setNotice(t("tarot.voice.failed"));
    }, 12000);
    try {
      const next = await startHintSpeechRecognition({
        language: locale,
        continuous: true,
        keepListening: true,
        signal: request.signal,
        onStart: () => {
          if (!current()) return;
          waitForQuiet();
          ceiling.current = setTimeout(() => { void confirm(); }, LISTENING_LIMIT_MS);
          setStatus("listening");
        },
        onLevel: level => {
          if (!current() || ended) return;
          for (const listener of levelListeners.current) listener(level);
          if (isSpeechLevel(level) && session.current && !stopping.current) waitForQuiet();
        },
        onProcessing: () => {
          if (!current() || ended) return;
          if (silence.current) clearTimeout(silence.current);
          setStatus("processing");
        },
        onTranscript: text => {
          if (!current() || ended) return;
          transcript = text;
          latest.current.onDraft([prefix, text.trim()].filter(Boolean).join(" "));
          if (!stopping.current) waitForQuiet();
        },
        onError: reason => {
          if (!current()) return;
          const key = reason === "no-speech" ? "noSpeech" : reason === "unavailable" ? "unavailable" : reason;
          ended = true;
          stop();
          setNotice(t(`tarot.voice.${key}`));
        },
        onEnd: finish,
      });
      if (!current() || ended) await next.cancel();
      else session.current = next;
    } catch {
      if (current()) {
        ended = true;
        stop();
        setNotice(value => value ?? t("tarot.voice.failed"));
      }
    }
  }

  /** Ends the turn and keeps its words: flushes the last ones, then hands the text over. */
  async function confirm() {
    const active = turn.current, request = controller.current;
    if (!active || !request || stopping.current) return;
    if (!session.current) { stop(); return; }
    stopping.current = true;
    if (silence.current) clearTimeout(silence.current);
    try { await session.current.stop(); }
    finally {
      stopping.current = false;
      // A capture route that ended without saying so still gets its words kept.
      if (controller.current === request) active.finish();
    }
  }

  /** Ends the turn and throws its words away: the draft goes back to what it was. */
  function cancel() {
    const active = turn.current;
    if (!active) return;
    stop();
    latest.current.onDraft(active.prefix);
  }

  return { status, notice, start, stop, confirm, cancel, subscribeLevel };
}
