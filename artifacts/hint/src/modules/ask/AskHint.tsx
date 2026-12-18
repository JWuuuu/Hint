import { DeviceAccessNotice } from "../../components/app/DeviceAccessNotice";
import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { useLocalDay } from "../../lib/useLocalDay";
import { LetterStar } from "./LetterStar";
import { ASK_FOLLOW_UP_MAX_CHARS } from "./askContext";
import { useMotionPolicy } from "../../lib/motionPolicy";
import { Mail, X } from "lucide-react";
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
  const day = useLocalDay();
  const date = new Date(day + "T12:00:00").toLocaleDateString(language === "en" ? "en-GB" : language,
    { weekday: "long", day: "numeric", month: "long" });
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [outgoing, setOutgoing] = useState<{ text: string; first: boolean } | null>(null);
  useEffect(() => {
    if (!outgoing) return;
    if (chat.error) { setOutgoing(null); return; }
    const timer = window.setTimeout(() => setOutgoing(null), reduced ? 160 : 400);
    return () => window.clearTimeout(timer);
  }, [outgoing, reduced, chat.error]);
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

  const leaving = Boolean(outgoing && !chat.error);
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
  }, [chat.messages.length, lastQuestion?.id, chat.isThinking, reduced, leaving]);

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
  const needsAttention = chat.error || voiceNotice || chat.historySaved === false || chat.canRestoreDraft || chat.draftError;
  const writing = keyboardOpen || chat.draft || voiceStatus !== "idle" || needsAttention;
  const collapsed = !empty && !leaving && (chat.isThinking || !writing);
  const showStarters = empty && !writing && !leaving;

  function sendLetter(text: string) {
    const question = text.trim();
    if (question && question.length <= ASK_FOLLOW_UP_MAX_CHARS && !chat.isThinking && !chat.isLimited) {
      setOutgoing({ text, first: empty });
      setKeyboardOpen(false);
      layoutRef?.current?.querySelector("textarea")?.blur();
    }
    void chat.sendMessage(text);
  }

  const historyLocked = leaving || chat.isThinking || chat.historySaved === false;
  const tarotLabel = roomResumeText(language, "askTarot");
  const starters = [t("ask.starter.3"), t("ask.starter.2"), t("ask.starter.1")];

  return (
    <div className="hint-ask flex h-full min-h-0 w-full flex-col items-center" data-reduced={reduced}
      onFocusCapture={event => { if (event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLInputElement) setKeyboardOpen(true); }}
      onBlurCapture={event => {
        if (event.relatedTarget instanceof Element && event.relatedTarget.closest(".ask-paper")) return;
        setKeyboardOpen(false);
      }}>
      <div className="ask-layout flex h-full min-h-0 w-full max-w-[42rem] flex-col">
        <header className="ask-bar">
          <BackLink href="/app" />
          <Dialog>
            <DialogTrigger className="ask-icon ml-auto" aria-label={t("quality.askHistory")}>
              <Mail size={22} strokeWidth={1.6} aria-hidden />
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

        <div className="ask-body" data-empty={empty || (leaving && outgoing?.first)} data-collapsed={collapsed} data-leaving={leaving}>
          <div ref={scrollRef} role="region" aria-label={t("module.ask.title")}
            className="hint-app-scroll ask-thread">
            {chat.messages.map((message, index) => {
              // A saved thread can end with an unanswered question. Keep its
              // handoff available until there is a reply to carry the action.
              const question = message.role === "assistant" ? chat.messages[index - 1]
                : chat.messages[index + 1]?.role !== "assistant" && !chat.isThinking ? message : undefined;
              const tarotAction = question?.role === "user" && chat.historySaved && !detectCrisis(question.content) && (
                <button type="button" className="ask-icon" aria-label={tarotLabel} title={tarotLabel}
                  disabled={chat.isThinking || voiceStatus !== "idle" || chat.draftError}
                  onClick={() => openTarot(question.id)}>
                  <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
                    <rect x="6" y="3.5" width="10" height="15" rx="1.6" transform="rotate(-8 11 11)" />
                    <rect x="9" y="5.5" width="10" height="15" rx="1.6" transform="rotate(7 14 13)" />
                  </svg>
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
            })}
            {chat.isThinking && (
              <div role="status" className="ask-thinking ask-reply font-serif italic">
                <LetterStar />
                {t("ask.thinking")}
              </div>
            )}
          </div>

          <div className="ask-writing" ref={layoutRef} data-guide-fade="">
            <div data-keyboard-bar className="ask-paper" onClick={event => {
              if (collapsed && event.target === event.currentTarget) inputRef.current?.focus();
            }}>
              {guideEnabled && <HintGuideSlot context={guideContext} className="ask-corner" />}
              {!collapsed && (
                <>
                  <div className="ask-letterhead font-serif">
                    <span>HINT</span>
                    <time dateTime={day}>{date}</time>
                  </div>
                  <div className="ask-dear font-serif">{t("ask.salutation")}</div>
                </>
              )}
              <FollowUpInput
                variant="ask"
                collapsed={collapsed}
                value={collapsed ? "" : leaving && outgoing ? outgoing.text : chat.draft}
                onValueChange={chat.setDraft}
                ref={inputRef}
                onSend={sendLetter}
                isThinking={chat.isThinking || leaving}
                disabled={chat.isLimited}
                onVoiceNotice={setVoiceNotice}
                onVoiceStatusChange={setVoiceStatus}
                onOpenVoiceConversation={() => { speech.stop(); setVoiceConversationOpen(true); }}
              />
            </div>

            <div className="ask-feedback">
              {chat.canRestoreDraft && <div className="ask-notice">
                <span>{roomResumeText(language, "draftReady")}</span>
                <button type="button" onClick={() => { chat.restoreDraft(); inputRef.current?.focus(); }}>
                  {roomResumeText(language, "restoreDraft")}
                </button>
              </div>}
              {chat.historySaved === false && <div role="alert" className="ask-notice">
                <span>{t("quality.askUnsaved")}</span>
                <button type="button" onClick={chat.retrySaveHistory}>{t("quality.retry")}</button>
              </div>}
              {chat.error && (
                <div role="status" data-testid="ask-error" className="ask-notice">
                  {chat.connectionIssue ? <DeviceAccessNotice issue={chat.connectionIssue} /> : <span>{chat.error}</span>}
                  {chat.canRetry !== false && <button type="button" disabled={chat.isThinking || chat.isLimited}
                    onClick={() => sendLetter(chat.draft)}>{t("quality.retry")}</button>}
                </div>
              )}
              {chat.draftError && <div role="status">{t("quality.draftFailed")}</div>}
              {voiceNotice && <div role="alert">{voiceNotice}</div>}
            </div>
            {showStarters && (
              <div className="ask-starters">
                <small>{t("ask.borrow")}</small>
                {starters.map(starter => (
                  <button key={starter} type="button" className="font-serif italic" onClick={() => {
                    inputRef.current?.setValue(starter);
                    inputRef.current?.focus();
                  }}>{starter}</button>
                ))}
              </div>
            )}
          </div>
        </div>
        {voiceConversationOpen && <TarotVoiceConversation onSend={text => { chat.setDraft(text); return chat.sendMessage(text); }} busy={chat.isThinking} playback={speech}
          onClose={() => { speech.stop(); setVoiceConversationOpen(false); }} />}
      </div>
    </div>
  );
}
