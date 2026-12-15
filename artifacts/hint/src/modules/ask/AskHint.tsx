import { DeviceAccessNotice } from "../../components/app/DeviceAccessNotice";
import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { motion } from "../../lib/quietMotion";
import { useMotionPolicy } from "../../lib/motionPolicy";
import { MessageCircle, Sparkles } from "lucide-react";
import { IVORY, GOLD, TEXT_HALO } from "../hold/atmosphere";
import { ChatMessage } from "../hold/chat/components/ChatMessage";
import { FollowUpInput, type FollowUpInputHandle } from "../hold/chat/components/FollowUpInput";
import { useAskHintChat } from "./useAskHintChat";
import { useLanguage } from "../../lib/i18n";
import { listAskHistory, subscribeToAskHistory } from "./askHistory";
import { getAnonId } from "../../lib/identity";
import { detectCrisis } from "../../lib/crisisSupport";
import { roomVisitWasClosed } from "../../components/app/roomVisits";
import { hasUnfinishedTarotSession, loadActiveTarotSession } from "../tarot/logic/activeTarotSession";
import { roomResumeText } from "../../components/app/roomResumeCopy";
import { BackLink } from "../../components/app/AppChrome";
import { HintGuideSlot, useHintGuideEnabled } from "../../components/mascot/HintGuide";
import { askGuideContext } from "../../components/mascot/hintGuideContext";
import { useHintTyping } from "../../components/mascot/useHintTyping";
import { useTarotSpeechPlayback } from "../tarot/logic/useTarotSpeechPlayback";
import { useAskComposerVisibility } from "./useAskComposerVisibility";
import { TarotVoiceConversation } from "../tarot/components/TarotVoiceConversation";

/**
 * Ask Hint — a standalone ambient chat. No cards on the table, no
 * reading scaffolding. Opens with a quiet invitation and lets the person
 * say whatever they came to say.
 */
export function AskHint() {
  const chat = useAskHintChat();
  const [, navigate] = useLocation();
  const [blockedQuestion, setBlockedQuestion] = useState<string | null>(null);
  const speech = useTarotSpeechPlayback();
  const speechInConversation = chat.messages.some(message => message.id === speech.id);
  const { t, language } = useLanguage();
  const { reduced } = useMotionPolicy();
  const inputRef = useRef<FollowUpInputHandle | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const questionRef = useRef<HTMLDivElement | null>(null);
  const lastQuestion = chat.messages.findLast(message => message.role === "user");
  const layoutRef = useAskComposerVisibility();
  const [history, setHistory] = useState(() => listAskHistory(getAnonId()));
  const guideEnabled = useHintGuideEnabled();
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const typing = useHintTyping(chat.draft ?? "");
  const [voiceStatus, setVoiceStatus] = useState<"idle" | "starting" | "listening" | "processing">("idle");
  // The full-screen spoken conversation; it speaks Hint's answers itself.
  const [voiceConversationOpen, setVoiceConversationOpen] = useState(false);
  const guideContext = { ...askGuideContext({ messageCount: chat.messages.length, thinking: chat.isThinking,
    lastRole: chat.messages.at(-1)?.role, error: chat.error, typing: typing && voiceStatus === "idle", keyboardOpen,
    playbackStatus: speechInConversation && !chat.isThinking ? speech.status : "idle" }),
    ...(voiceStatus !== "idle" ? { phase: voiceStatus === "listening" ? "listening" as const : "preparing" as const } : {}) };
  useEffect(() => { if (voiceStatus !== "idle") speech.stop(); }, [voiceStatus, speech.stop]);
  useEffect(() => {
    if (voiceConversationOpen) return;
    if (speech.id && (!speechInConversation || chat.isThinking)) speech.stop();
  }, [voiceConversationOpen, speech.id, speechInConversation, chat.isThinking, speech.stop]);
  useEffect(() => subscribeToAskHistory(() => setHistory(listAskHistory(getAnonId()))), []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const hasActivity = chat.messages.length > 0 || chat.isThinking;
    // A long reply should leave the question visible. Only limit automatic scrolling.
    const question = questionRef.current;
    const top = question && el.clientHeight
      ? Math.max(0, el.scrollTop + question.getBoundingClientRect().top - el.getBoundingClientRect().top - 12)
      : hasActivity ? el.scrollHeight : 0;
    el.scrollTo({ top, behavior: reduced || !hasActivity ? "auto" : "smooth" });
  }, [chat.messages.length, lastQuestion?.id, chat.isThinking, reduced]);

  function openTarot(messageId: string) {
    const session = roomVisitWasClosed("tarot") ? null : loadActiveTarotSession();
    if (session && hasUnfinishedTarotSession(session)) {
      setBlockedQuestion(messageId);
      return;
    }
    // The room exit dialog can still cancel navigation. Only carry a saved ID.
    setBlockedQuestion(null);
    navigate("/app/tarot", { state: { askMessageId: messageId } });
  }

  const empty = chat.messages.length === 0;
  // Removing the large guide on focus shifts the invitation by a full card height.
  const keepInvitation = typeof document !== "undefined" && document.documentElement.dataset.hintPlatform === "ios";
  const companionInHeader = guideEnabled && (!empty || chat.isThinking || (keyboardOpen && !keepInvitation));
  const starters = [t("ask.starter.1"), t("ask.starter.2"), t("ask.starter.3")];

  return (
    <div className="hint-ask flex h-full min-h-0 w-full flex-col items-center"
      onFocusCapture={event => { if (event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLInputElement) setKeyboardOpen(true); }}
      onBlurCapture={event => { if (event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLInputElement) setKeyboardOpen(false); }}>
      <div ref={layoutRef} className="flex h-full min-h-0 w-full max-w-[42rem] flex-col overflow-y-auto">
        {/* Header */}
        <header className="flex shrink-0 items-center justify-between gap-2 px-5 pb-1 pt-[calc(var(--hint-safe-top)+0.5rem)]">
          {/* The same way home as every other room. */}
          <BackLink href="/app" className="shrink-0" />
          <span
            className="min-w-0 flex-1 text-center font-serif text-[12px] uppercase tracking-[0.24em]"
            style={{ color: IVORY.mute }}
          >
            {t("ask.room")}
          </span>
          {companionInHeader
            ? <HintGuideSlot context={guideContext} className="h-16 w-16 shrink-0" />
            : <span className="h-16 w-16 shrink-0" aria-hidden />}
        </header>
        <div className="shrink-0 px-5 text-xs">
          {chat.canRestoreDraft && <div className="mb-2 rounded-2xl border p-3" style={{ borderColor: "var(--hint-border)", color: "var(--hint-muted)" }}>
            <p>{roomResumeText(language, "draftReady")}</p>
            <button type="button" className="min-h-11 py-2 text-left underline" onClick={() => { chat.restoreDraft(); inputRef.current?.focus(); }}>{roomResumeText(language, "restoreDraft")}</button>
          </div>}
          {history.length > 0 && <details className="mb-2">
            <summary className="min-h-11 cursor-pointer py-3">{t("quality.askHistory")}</summary>
            <div className="max-h-40 overflow-y-auto">
              {history.map(item => <button key={item.id} type="button" disabled={chat.isThinking || chat.historySaved === false} onClick={() => chat.openConversation(item.id)} className="block min-h-11 w-full break-words py-3 text-left">{item.messages.find(message => message.role === "user")?.content}</button>)}
            </div>
          </details>}
          {chat.messages.length > 0 && <button type="button" disabled={chat.isThinking || chat.historySaved === false} className="min-h-11 underline" onClick={chat.newConversation}>{t("quality.askNew")}</button>}
          {chat.historySaved === false && <p role="alert">{t("quality.askUnsaved")} <button type="button" className="min-h-11 underline" onClick={chat.retrySaveHistory}>{t("quality.retry")}</button></p>}
          {chat.historySaved === true && <p role="status" className="pb-2">{t("quality.askSaved")}</p>}
        </div>

        {/* Scrollable thread */}
        <div
          ref={scrollRef}
          role="region" aria-label={t("module.ask.title")}
          className="hint-app-scroll flex-1 scroll-pb-12 space-y-8 px-5 py-6"
        >
          {empty ? (
            <div
              className={`mx-auto flex w-full max-w-xl flex-col items-center gap-6 text-center select-none ask-invitation ${guideEnabled ? "pt-0" : "pt-10"}`}
            >
              <div 
                className="w-full rounded-[8px] border p-5 sm:p-7"
                style={{
                  background: "var(--hint-card-surface)",
                  borderColor: "var(--hint-border)",
                  boxShadow: "var(--hint-elevated-shadow)",
                }}
              >
                {!companionInHeader && <HintGuideSlot context={guideContext} className="mx-auto -my-4 aspect-square w-60 max-w-full [@media(max-height:700px)]:w-48" fallback={<div
                  className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-[8px]"
                  style={{
                    color: GOLD.ink,
                    background: "rgba(206,178,110,0.10)",
                    border: "1px solid rgba(206,178,110,0.24)",
                  }}
                >
                  <MessageCircle size={22} strokeWidth={1.7} />
                </div>} />}
                <p
                  className="font-sans text-[11px] font-medium uppercase tracking-[0.14em]"
                  style={{ color: IVORY.mute }}
                >
                  {t("ask.brand")}
                </p>
                <h1
                  className="mt-4 font-serif text-[34px] leading-none sm:text-[44px]"
                  style={{ color: IVORY.strong, textShadow: TEXT_HALO.soft }}
                >
                  {t("ask.title")}
                </h1>
                <p
                  className="mx-auto mt-4 max-w-md font-sans text-[13.5px] leading-relaxed"
                  style={{ color: IVORY.body }}
                >
                  {t("ask.body")}
                </p>
                <div className="mt-6 flex flex-col gap-2 text-left ask-starters">
                  {starters.map((starter) => (
                    <button
                      key={starter}
                      type="button"
                      onClick={() => {
                        inputRef.current?.setValue(starter);
                        inputRef.current?.focus();
                      }}
                      className="flex min-h-12 items-center justify-between gap-3 rounded-[10px] border px-4 py-3 text-left font-sans text-[14px] font-medium leading-snug transition-colors"
                      style={{
                        color: IVORY.body,
                        background: "var(--hint-card-surface-muted)",
                        borderColor: "var(--hint-border)",
                      }}
                    >
                      <span>{starter}</span>
                      <Sparkles aria-hidden size={14} style={{ color: GOLD.ink }} />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            chat.messages.map(message => (
              <div key={message.id} ref={message === lastQuestion ? questionRef : undefined}>
                <ChatMessage message={message} speech={speech} />
                {message.role === "user" && chat.historySaved && !detectCrisis(message.content) && (
                  <div className="text-right text-sm" style={{ color: IVORY.body }}>
                    <button type="button" className="inline-flex min-h-11 items-center gap-2 underline underline-offset-4"
                      disabled={chat.isThinking || voiceStatus !== "idle" || chat.draftError}
                      onClick={() => openTarot(message.id)}>
                      <Sparkles aria-hidden size={14} />{roomResumeText(language, "askTarot")}
                    </button>
                    {blockedQuestion === message.id && (
                      <div role="status">
                        <p>{roomResumeText(language, "tarotInProgress")}</p>
                        <button type="button" className="min-h-11 underline" data-room-target="/app/tarot"
                          onClick={() => navigate("/app/tarot")}>{t("tarot.room")}</button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))
          )}

          {chat.isThinking && (
            <motion.div
              role="status"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="flex items-center gap-3 py-1"
            >
              <motion.span
                animate={{ opacity: [0.3, 0.85, 0.3] }}
                transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}
                className="w-1.5 h-1.5 rounded-full"
                style={{
                  background: IVORY.primary,
                  boxShadow: "0 0 10px rgba(255,240,210,0.5)",
                }}
              />
              <span
                className="font-serif italic text-[13px]"
                style={{ color: IVORY.body }}
              >
                {t("ask.thinking")}
              </span>
            </motion.div>
          )}

        </div>

        {/* Pinned above the composer, outside the thread, so a failed send is
            explained where the returned question is, whatever the scroll. */}
        {chat.error && (
          <div className="shrink-0 px-5 pb-2">
            <p
              role="status"
              data-testid="ask-error"
              className="flex flex-wrap items-center gap-x-3 rounded-2xl border px-4 py-2.5 font-sans text-sm leading-snug"
              style={{ color: IVORY.body, borderColor: "var(--hint-border)", background: "var(--hint-card-surface)" }}
            >
              {chat.connectionIssue ? <DeviceAccessNotice issue={chat.connectionIssue} /> :
                <span className="min-w-0 flex-1 py-1 text-pretty">{chat.error}</span>}
              {chat.canRetry !== false && <button type="button" className="min-h-11 min-w-11 shrink-0 underline" disabled={chat.isThinking || chat.isLimited} onClick={() => void chat.sendMessage(chat.draft)}>{t("quality.retry")}</button>}
            </p>
          </div>
        )}

        {chat.draftError && <p role="status" className="px-5 text-sm">{t("quality.draftFailed")}</p>}
        {/* Input */}
        <FollowUpInput
          value={chat.draft}
          onValueChange={chat.setDraft}
          ref={inputRef}
          onSend={(t) => void chat.sendMessage(t)}
          isThinking={chat.isThinking}
          disabled={chat.isLimited}
          onVoiceStatusChange={setVoiceStatus}
          onOpenVoiceConversation={() => { speech.stop(); setVoiceConversationOpen(true); }}
        />
        {voiceConversationOpen && <TarotVoiceConversation onSend={text => { chat.setDraft(text); return chat.sendMessage(text); }} busy={chat.isThinking} playback={speech}
          onClose={() => { speech.stop(); setVoiceConversationOpen(false); }} />}
      </div>
    </div>
  );
}
