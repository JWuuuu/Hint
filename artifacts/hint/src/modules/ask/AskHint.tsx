import { DeviceAccessNotice } from "../../components/app/DeviceAccessNotice";
import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { motion } from "../../lib/quietMotion";
import { useMotionPolicy } from "../../lib/motionPolicy";
import { History, Layers, X } from "lucide-react";
import { Dialog, DialogClose, DialogOverlay, DialogPortal, DialogSurface, DialogTitle, DialogTrigger } from "../../components/ui/dialog";
import "./ask-letters.css";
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
  const title = t("ask.title");
  const accent = t("ask.titleAccent");
  const [opening, ending] = title.split(accent);
  const historyLocked = chat.isThinking || chat.historySaved === false;
  const tarotLabel = roomResumeText(language, "askTarot");
  const starters = [t("ask.starter.1"), t("ask.starter.2"), t("ask.starter.3")];

  return (
    <div className="hint-ask flex h-full min-h-0 w-full flex-col items-center"
      onFocusCapture={event => { if (event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLInputElement) setKeyboardOpen(true); }}
      onBlurCapture={event => { if (event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLInputElement) setKeyboardOpen(false); }}>
      <div ref={layoutRef} className="ask-layout flex h-full min-h-0 w-full max-w-[42rem] flex-col overflow-y-auto">
        <header className="flex shrink-0 items-center gap-2 px-5 pb-1 pt-[calc(var(--hint-safe-top)+0.5rem)]">
          <BackLink href="/app" />
          {guideEnabled && !empty && <HintGuideSlot context={guideContext} className="ml-auto h-16 w-16 shrink-0" />}
          <Dialog>
            <DialogTrigger className="ask-icon ml-auto" aria-label={t("quality.askHistory")}>
              <History size={20} strokeWidth={1.6} aria-hidden />
            </DialogTrigger>
            <DialogPortal>
              <DialogOverlay className="ask-history-overlay" />
              <DialogSurface className="ask-history-sheet" aria-describedby={undefined}>
                <div className="flex items-center justify-between gap-2">
                  <DialogTitle className="font-serif">{t("quality.askHistory")}</DialogTitle>
                  <DialogClose className="ask-icon" aria-label={t("ask.close")}><X size={20} aria-hidden /></DialogClose>
                </div>
                <DialogClose disabled={historyLocked} onClick={chat.newConversation}>{t("quality.askNew")}</DialogClose>
                {chat.historySaved === true && <p role="status">{t("quality.askSaved")}</p>}
                {history.map(item => (
                  <DialogClose key={item.id} disabled={historyLocked} onClick={() => chat.openConversation(item.id)}
                    className="ask-history-entry font-serif italic">
                    {item.messages.find(message => message.role === "user")?.content}
                  </DialogClose>
                ))}
              </DialogSurface>
            </DialogPortal>
          </Dialog>
        </header>

        <div ref={scrollRef} role="region" aria-label={t("module.ask.title")}
          className="hint-app-scroll ask-thread flex-1 space-y-8 px-5 py-6">
          {chat.canRestoreDraft && <div className="ask-notice">
            <p>{roomResumeText(language, "draftReady")}</p>
            <button type="button" onClick={() => { chat.restoreDraft(); inputRef.current?.focus(); }}>
              {roomResumeText(language, "restoreDraft")}
            </button>
          </div>}
          {empty ? (
            <section className="ask-invitation select-none">
              <div>
                <div className="flex items-center justify-between gap-3">
                  <h1 className="min-w-0 flex-1 font-serif">
                    {opening}{ending !== undefined && <em>{accent}</em>}{ending}
                  </h1>
                  {guideEnabled && <HintGuideSlot context={guideContext} className="h-20 w-20 shrink-0" />}
                </div>
                <p>{t("ask.body")}</p>
                <div className="ask-starters">
                  {starters.map(starter => (
                    <button key={starter} type="button" className="font-serif italic"
                      onClick={() => {
                        inputRef.current?.setValue(starter);
                        inputRef.current?.focus();
                      }}>
                      {starter}
                    </button>
                  ))}
                </div>
              </div>
            </section>
          ) : (
            chat.messages.map((message, index) => {
              // A saved thread can end with an unanswered question. Keep its
              // handoff available until there is a reply to carry the action.
              const question = message.role === "assistant" ? chat.messages[index - 1]
                : chat.messages[index + 1]?.role !== "assistant" && !chat.isThinking ? message : undefined;
              const tarotAction = question?.role === "user" && chat.historySaved && !detectCrisis(question.content) && (
                <button type="button" className="ask-icon" aria-label={tarotLabel} title={tarotLabel}
                  disabled={chat.isThinking || voiceStatus !== "idle" || chat.draftError}
                  onClick={() => openTarot(question.id)}>
                  <Layers size={17} strokeWidth={1.6} aria-hidden />
                </button>
              );
              return (
                <div key={message.id} ref={message === lastQuestion ? questionRef : undefined}>
                  <ChatMessage variant="ask" message={message} speech={speech} replyAction={tarotAction} />
                  {message.role === "user" && tarotAction && <div className="flex justify-end">{tarotAction}</div>}
                  {tarotAction && blockedQuestion === question.id && (
                    <div role="status" className="ask-notice">
                      <p>{roomResumeText(language, "tarotInProgress")}</p>
                      <button type="button" data-room-target="/app/tarot" onClick={() => navigate("/app/tarot")}>
                        {t("tarot.room")}
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}

          {chat.isThinking && (
            <motion.p role="status" initial={{ opacity: 0 }} animate={{ opacity: 1 }}
              className="ask-thinking font-serif italic">
              {t("ask.thinking")}
            </motion.p>
          )}
        </div>

        {/* Keep recovery actions beside the draft, even after a long exchange. */}
        {(chat.error || chat.draftError || chat.historySaved === false) && (
          <div className="ask-feedback px-5">
            {chat.historySaved === false && <p role="alert" className="ask-notice">
              <span>{t("quality.askUnsaved")}</span>
              <button type="button" onClick={chat.retrySaveHistory}>{t("quality.retry")}</button>
            </p>}
            {chat.error && (
              <p role="status" data-testid="ask-error" className="ask-notice">
                {chat.connectionIssue ? <DeviceAccessNotice issue={chat.connectionIssue} /> : <span>{chat.error}</span>}
                {chat.canRetry !== false && <button type="button" disabled={chat.isThinking || chat.isLimited}
                  onClick={() => void chat.sendMessage(chat.draft)}>{t("quality.retry")}</button>}
              </p>
            )}
            {chat.draftError && <p role="status">{t("quality.draftFailed")}</p>}
          </div>
        )}
        <FollowUpInput
          variant="ask"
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
