import { LetterStar } from "../../../ask/LetterStar";
import { usesContentSizing } from "../../../../lib/mobile/iosKeyboard";
import {
  useState,
  useRef,
  useEffect,
  useImperativeHandle,
  forwardRef,
  type KeyboardEvent,
} from "react";
import { AudioLines, Mic, SendHorizontal } from "lucide-react";
import { VoiceRecordingBar } from "../../../../components/voice/VoiceRecordingBar";
import { useReadingDictation } from "../../../tarot/logic/useReadingDictation";
import { IVORY } from "../../atmosphere";
import { useLanguage } from "../../../../lib/i18n";

interface Props {
  variant?: "ask";
  collapsed?: boolean;
  onVoiceNotice?: (notice: string | null) => void;
  onSend: (text: string) => void;
  value?: string;
  onValueChange?: (value: string) => void;
  isThinking: boolean;
  disabled?: boolean;
  onVoiceStatusChange?: (status: "idle" | "starting" | "listening" | "processing") => void;
  /** When given, an empty box offers a spoken conversation where Send would be. */
  onOpenVoiceConversation?: () => void;
}

export interface FollowUpInputHandle {
  focus: () => void;
  setValue: (text: string) => void;
}

export const FollowUpInput = forwardRef<FollowUpInputHandle, Props>(
  function FollowUpInput({ variant, collapsed, onVoiceNotice, onSend, isThinking, disabled, value, onValueChange, onVoiceStatusChange, onOpenVoiceConversation }, ref) {
    const ask = variant === "ask";
    const [localText, setLocalText] = useState("");
    const text = value ?? localText;
    const setText = (next: string) => { setLocalText(next); onValueChange?.(next); };
    const [focused, setFocused] = useState(false);
    const taRef = useRef<HTMLTextAreaElement | null>(null);
    const { t, language } = useLanguage();
    const dictation = useReadingDictation({ draft: text, onDraft: setText, onComplete: setText, language, t });
    const voiceActive = dictation.status !== "idle";
    // While listening, the words heard so far take the place of the status line.
    const heardWords = dictation.status === "listening" ? text.trim() : "";
    const voiceStatusKey = dictation.status === "processing" ? "tarot.voice.processing" : dictation.status === "starting" ? "tarot.flow.question.voiceStarting" : "tarot.flow.question.voiceListening";
    useEffect(() => { onVoiceNotice?.(dictation.notice); }, [dictation.notice, onVoiceNotice]);
    useEffect(() => { onVoiceStatusChange?.(dictation.status); }, [dictation.status, onVoiceStatusChange]);
    useEffect(() => { if (isThinking || disabled) dictation.stop(); }, [isThinking, disabled, dictation.stop]);

    useImperativeHandle(ref, () => ({
      focus: () => taRef.current?.focus(),
      setValue: (v: string) => setText(v),
    }));

    useEffect(() => {
      const ta = taRef.current;
      if (ask || !ta || usesContentSizing()) return;
      ta.style.height = "auto";
      ta.style.height = Math.min(ta.scrollHeight, 140) + "px";
    }, [ask, text]);

    const submit = () => {
      const trimmed = text.trim();
      if (!trimmed || isThinking || disabled || voiceActive) return;
      onSend(trimmed);
      if (value === undefined) setText("");
    };

    const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
        e.preventDefault();
        submit();
      }
    };

    const canOpenVoice = !text.trim() && !isThinking && !disabled;
    const canSend = text.trim().length > 0 && !isThinking && !disabled && !voiceActive;

    if (ask) {
      return (
        <>
          {dictation.status === "idle" ? (
            <textarea ref={taRef} rows={1} value={text} className="ask-lines font-serif"
              aria-label={collapsed ? t("ask.writeBack") : t("module.ask.title")}
              placeholder={collapsed ? t("ask.writeBack") : t("ask.placeholder")}
              disabled={isThinking || disabled}
              onChange={event => setText(event.target.value)} onKeyDown={onKey} />
          ) : (
            <div className="ask-lines font-serif" role="status">
              {heardWords || t(voiceStatusKey)}
            </div>
          )}
          <div className="ask-writing-row" hidden={collapsed}
            onPointerDown={event => event.preventDefault()}>
            {dictation.status !== "idle" ? (
              <VoiceRecordingBar status={dictation.status} subscribeLevel={dictation.subscribeLevel}
                onCancel={dictation.cancel} onConfirm={() => { void dictation.confirm(); }}
                labels={{ listening: t("tarot.flow.question.voiceListening"), starting: t("tarot.flow.question.voiceStarting"),
                  processing: t("tarot.voice.processing"), cancel: t("tarot.voice.cancel"), confirm: t("tarot.voice.confirm") }} />
            ) : (
              <>
                <button type="button" className="ask-icon" aria-label={t("tarot.voice.start")}
                  disabled={isThinking || disabled} onClick={() => void dictation.start()}>
                  <Mic size={24} strokeWidth={1.6} aria-hidden />
                </button>
                {onOpenVoiceConversation && (
                  <button type="button" className="ask-icon" aria-label={t("tarot.chatVoice.open")}
                    disabled={!canOpenVoice} onClick={onOpenVoiceConversation}>
                    <AudioLines size={24} strokeWidth={1.6} aria-hidden />
                  </button>
                )}
              </>
            )}
          </div>
          <button type="button" className="ask-seal" aria-label={collapsed ? t("ask.writeBack") : t("common.send")}
            disabled={collapsed ? isThinking || disabled : !canSend}
            onClick={() => collapsed ? taRef.current?.focus() : submit()}>
            <LetterStar />
          </button>
        </>
      );
    }

    return (
      <div data-keyboard-bar className="relative shrink-0 px-5 pb-[calc(var(--hint-safe-bottom)+1rem)] pt-3">
        {(dictation.notice || voiceActive) && <p role={dictation.notice ? "alert" : heardWords ? undefined : "status"} className="relative z-10 mb-2 line-clamp-3 text-xs" style={{ color: IVORY.body }}>
          {dictation.notice || heardWords || t(voiceStatusKey)}
        </p>}
        <div
          aria-hidden
          className="absolute inset-x-0 -top-10 h-10 pointer-events-none"
          style={{
            background: "var(--hint-chat-input-veil)",
          }}
        />
        <div
          className="flex flex-wrap items-end justify-end gap-3 rounded-[12px] border backdrop-blur-[3px] px-4 py-3 transition-colors duration-500"
          style={{
            color: IVORY.body,
            background: "var(--hint-chat-input-bg)",
            borderColor: focused
              ? "var(--hint-chat-input-border-focus)"
              : "var(--hint-chat-input-border)",
            boxShadow: focused
              ? "var(--hint-chat-input-shadow-focus)"
              : "var(--hint-chat-input-shadow)",
          }}
        >
          {dictation.status !== "idle" ? <VoiceRecordingBar status={dictation.status} subscribeLevel={dictation.subscribeLevel}
            onCancel={dictation.cancel} onConfirm={() => { void dictation.confirm(); }}
            labels={{ listening: t("tarot.flow.question.voiceListening"), starting: t("tarot.flow.question.voiceStarting"), processing: t("tarot.voice.processing"),
              cancel: t("tarot.voice.cancel"), confirm: t("tarot.voice.confirm") }} /> : <>
            <textarea
              ref={taRef}
              aria-label={t("module.ask.title")}
              rows={1}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={onKey}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              placeholder={isThinking ? t("chat.placeholderThinking") : t("chat.placeholder")}
              disabled={isThinking || disabled}
                className="hint-chat-input min-h-11 min-w-[min(100%,8rem)] flex-1 resize-none bg-transparent font-sans text-[16px] leading-relaxed focus:outline-none"
              style={{
                color: IVORY.primary,
                maxHeight: 140,
              }}
            />
            <button type="button" aria-label={t("tarot.voice.start")}
              disabled={isThinking || disabled} onClick={() => { void dictation.start(); }}
              className="grid min-h-11 min-w-11 shrink-0 place-items-center rounded-full disabled:opacity-40" style={{ color: IVORY.body }}>
              <Mic size={18} />
            </button>
            {onOpenVoiceConversation && !text.trim() && !isThinking && !disabled ? <button type="button" onClick={onOpenVoiceConversation}
              aria-label={t("tarot.chatVoice.open")} title={t("tarot.chatVoice.open")}
              className="flex min-h-11 min-w-11 items-center justify-center rounded-full px-3 transition-[opacity,transform] duration-150 ease-out hover:opacity-90 active:scale-[0.96]"
              style={{ color: "#08070B", background: "linear-gradient(145deg, rgba(243,212,144,0.98), rgba(122,226,214,0.92))" }}>
              <AudioLines size={18} aria-hidden />
            </button> : <button
              type="button"
              onClick={submit}
              disabled={!canSend}
              className="flex min-h-11 min-w-11 items-center justify-center rounded-full px-3 font-sans text-[13px] font-medium disabled:cursor-default transition-opacity duration-300 hover:opacity-90"
              style={{
                color: canSend ? "#08070B" : IVORY.dim,
                background: canSend
                  ? "linear-gradient(145deg, rgba(243,212,144,0.98), rgba(122,226,214,0.92))"
                  : "rgba(255,255,255,0.05)",
              }}
              aria-label={t("common.send")}
            >
              <SendHorizontal size={16} />
            </button>}
          </>}
        </div>
      </div>
    );
  }
);
