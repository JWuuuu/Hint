import { useEffect, useRef, useState } from "react";
import { Check, X } from "lucide-react";
import { barHeight, pushLevel } from "../../lib/voiceLevel";
import { useMotionPolicy } from "../../lib/motionPolicy";
import "./voice-recording-bar.css";

/** Marks across the wave; with the tick below the bar shows about 3.5 seconds of sound. */
export const WAVE_MARKS = 44;
export const WAVE_TICK_MS = 80;
const MAX_BAR = 28, HOLD = 0.72;
const quiet = () => Array.from({ length: WAVE_MARKS }, () => 0);

type WaveProps = {
  /** The wave moves only while `listening`; in any other state it rests as it is. */
  status: "starting" | "listening" | "processing";
  subscribeLevel: (listener: (level: number) => void) => () => void;
  label: string;
  className?: string;
};
type Props = Omit<WaveProps, "label" | "className"> & {
  onCancel: () => void;
  onConfirm: () => void;
  labels: { listening: string; starting: string; processing: string; cancel: string; confirm: string };
  className?: string;
};

/** The sound wave alone: quiet is a dot, a voice is a bar, the newest sound enters at the right. */
export function VoiceWave({ status, subscribeLevel, label, className = "" }: WaveProps) {
  const { reduced, pageVisible } = useMotionPolicy();
  const moving = status === "listening" && !reduced && pageVisible;
  const [history, setHistory] = useState(quiet);
  const peak = useRef(0), held = useRef(0), fresh = useRef(false);
  useEffect(() => {
    if (reduced || !pageVisible) return;
    return subscribeLevel(level => { peak.current = Math.max(peak.current, level); fresh.current = true; });
  }, [reduced, pageVisible, subscribeLevel]);
  useEffect(() => {
    if (!moving) return;
    const timer = setInterval(() => {
      // Capture routes report 10 to 20 times a second. A tick with no new sample
      // fades the last one instead of dropping to a dot between two loud samples.
      held.current = fresh.current ? peak.current : held.current * HOLD;
      peak.current = 0; fresh.current = false;
      setHistory(previous => pushLevel(previous, held.current, WAVE_MARKS));
    }, WAVE_TICK_MS);
    return () => clearInterval(timer);
  }, [moving]);
  return <div className={`hint-voice-wave ${className}`} data-status={status} role="img" aria-label={label}>
    {history.map((level, index) => <span key={index} data-voice-mark style={{ height: `${barHeight(level, MAX_BAR)}px` }} />)}
  </div>;
}

/**
 * The live voice bar: quiet is a dot, a voice is a bar, the newest sound enters at the
 * right. It takes the place of the text box while Hint listens, with Cancel and Confirm
 * at its end (reference: docs/voice-recording-bar).
 */
export function VoiceRecordingBar({ status, subscribeLevel, onCancel, onConfirm, labels, className = "" }: Props) {
  return <div className={`hint-voice-bar ${className}`} data-status={status}>
    <VoiceWave status={status} subscribeLevel={subscribeLevel} label={labels[status]} />
    <button type="button" className="hint-voice-action" onClick={onCancel} aria-label={labels.cancel} title={labels.cancel}><X size={19} strokeWidth={1.8} aria-hidden /></button>
    <button type="button" className="hint-voice-action hint-voice-confirm" onClick={onConfirm} disabled={status !== "listening"}
      aria-label={labels.confirm} title={labels.confirm}><Check size={19} strokeWidth={2} aria-hidden /></button>
  </div>;
}
