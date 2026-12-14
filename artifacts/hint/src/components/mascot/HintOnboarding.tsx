import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { useLanguage } from "../../lib/i18n";
import { useMotionPolicy } from "../../lib/motionPolicy";
import { LocalizedText } from "../../lib/LocalizedText";
import { onboardingDetails } from "../app/onboardingDetails";
import { LocalProfileSwitcher } from "../app/LocalProfileSwitcher";
import { HintGuideSlot, useHintGuideEnabled, useHintGuideFrames } from "./HintGuide";
import { triggerHaptic } from "../../lib/feedback";
import type { HintSceneContext } from "../../../mascot-library/versions/v3.2/src/index";
import { renderer, textures } from "./guideRenderer";
import "./hint-onboarding.css";

const MET_KEY = "hint_guide_welcome_seen_v32";
export function hasMetHint() {
  try { return localStorage.getItem(MET_KEY) === "1"; } catch { return false; }
}
function rememberGreeting() {
  try { localStorage.setItem(MET_KEY, "1"); } catch { /* A blocked write must not prevent Skip. */ }
}
export function onboardingGuideContext(step: string, keyboardOpen = false, introduction = false): HintSceneContext {
  return { room: step === "welcome" ? "welcome" : "profile", phase: "idle", hasMessages: false,
    typing: keyboardOpen, keyboardOpen, audioPlaying: false, introduction, shortFlight: introduction };
}

export function HintOnboardingBackdrop() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const sky = useRef<ReturnType<typeof import("../../../mascot-library/versions/v3.2/src/index").createJourneySky> | null>(null);
  const size = useRef("");
  const recordedWelcome = useRef(false);
  useEffect(() => {
    // The sky and character share the renderer. Start the texture map with
    // the sky instead of waiting for the slot to register and render again.
    textures.warm();
    renderer.warm();
  }, []);
  useHintGuideFrames(frame => {
    if (!canvas.current) return;
    const intro = frame.intro;
    // Returning readers have no flight. Only build its 1,600 stars and
    // allocate a canvas context when the guide actually needs the sky.
    if (intro && intro.skyFade < 1) {
      if (!sky.current && !canvas.current.getContext("2d")) return;
      sky.current ??= renderer.current()?.createJourneySky(canvas.current) ?? null;
      if (!sky.current) return;
      const bounds = canvas.current.getBoundingClientRect(), dimensions = `${bounds.width}:${bounds.height}`;
      if (dimensions !== size.current) { sky.current.resize(bounds.width, bounds.height);size.current = dimensions; }
      sky.current.draw(intro.time, intro.skyFade); // Also sets the sky opacity.
    } else if (sky.current) {
      canvas.current.style.opacity = "0";
      sky.current = null;
      size.current = "";
    }
    if (!recordedWelcome.current && frame.state.context.room === "welcome" && (!intro || intro.phase === "welcome" || intro.phase === "ready")) {
      recordedWelcome.current = true;
      rememberGreeting();
    }
  });
  return <canvas ref={canvas} className="hint-onboarding-guide-sky" aria-hidden="true" />;
}

const welcomeCopy: Record<string, { hello: string; body: string }> = {
  // After the hello, Hint says what Hint is: the daily letter, the cards, the sky, and asking.
  en: { hello: "Hi, I’m Hint.", body: "Draw a card, explore your sky or ask me a question. A new letter arrives every day." },
  zh: { hello: "嗨，我是 Hint。", body: "每天，我为你带来一封来自宇宙的信。抽一张牌，看看你的星空，或者直接问我。" },
  es: { hello: "Hola, soy Hint.", body: "Cada día te traigo una carta del universo. Saca una carta, lee tu cielo o simplemente pregúntame." },
  ja: { hello: "こんにちは、Hintです。", body: "毎日、宇宙からの手紙をお届けします。カードを引いたり、星を読んだり、気軽に聞いてみてください。" },
  ko: { hello: "안녕하세요, Hint예요.", body: "매일 우주에서 온 편지를 전해 드려요. 카드를 뽑고, 별을 읽고, 무엇이든 물어보세요." },
};

/** Hint's greeting is this far in before Begin starts to appear. */
const ACTIONS_AFTER_BUBBLE = 0.9;
// Allow 300 ms for the controls to finish fading in and 150 ms for scheduling.
const ACTIONS_LATEST_MS = 2550;
/** Hint peeks out of the logo, jumps free, and the way in arrives. */
const OPENING_HAPTICS: Record<string, "soft" | "select" | undefined> = { peek: "soft", jump: "select", welcome: "soft" };

export function HintOnboardingWelcome({ onContinue, onSkip = onContinue, replayIntro = false, leaving = false, waking = false }: { onContinue: () => void; onSkip?: () => void; replayIntro?: boolean; leaving?: boolean; waking?: boolean }) {
  const { language } = useLanguage(), copy = welcomeCopy[language] ?? welcomeCopy.en!;
  const root = useRef<HTMLElement>(null);
  const [introduction] = useState(() => replayIntro || !hasMetHint());
  // The opening plays alone: Begin and the profile list wait until Hint has come out and said hello.
  const guideEnabled = useHintGuideEnabled();
  const [arrived, setArrived] = useState(false);
  const lastPhase = useRef<string | null>(null);
  const { reduced } = useMotionPolicy();
  const waiting = introduction && guideEnabled && !arrived && !reduced;
  function skipIntro() {
    // The tester form replaces the flight before its greeting frame can run.
    rememberGreeting();
    onSkip();
  }
  useLayoutEffect(() => {
    if (!waiting) return;
    // The opening never holds the way in for good, even if its frames stop arriving.
    const timer = window.setTimeout(() => setArrived(true), ACTIONS_LATEST_MS);
    return () => window.clearTimeout(timer);
  }, [waiting]);
  useHintGuideFrames(frame => {
    if (!root.current || frame.state.context.room !== "welcome") return;
    const phase = frame.intro?.phase ?? "ready";
    if (!frame.intro && lastPhase.current === "ready") return;
    const bubble = frame.intro?.bubble ?? 1;
    root.current.style.setProperty("--hello-opacity", String(bubble));
    if (phase !== lastPhase.current) {
      root.current.dataset.phase = phase;
      // One touch for each beat of the opening, and only while it is really playing.
      const beat = lastPhase.current !== null && !frame.state.reducedMotion ? OPENING_HAPTICS[phase] : undefined;
      if (beat) triggerHaptic(beat);
      lastPhase.current = phase;
    }
    if (introduction && !arrived && (phase === "ready" || (phase === "welcome" && bubble >= ACTIONS_AFTER_BUBBLE))) {
      setArrived(true);
    }
  });
  return <section ref={root} className={`hint-guide-welcome${leaving ? " hint-guide-welcome-leaving" : ""}`} inert={leaving || undefined} aria-hidden={leaving || undefined} data-testid="hint-guide-welcome"
    data-actions={waiting ? "waiting" : introduction ? "arrived" : undefined}>
    <header className="hint-guide-welcome-header"><span aria-hidden="true">Hint</span><button type="button" onClick={skipIntro}>{onboardingDetails[language].skip}</button></header>
    <div className="hint-guide-welcome-stage">
      <h1 className="hint-guide-welcome-bubble">{copy.hello}</h1>
      <HintGuideSlot priority={110} context={onboardingGuideContext("welcome", false, waiting)} className="hint-guide-welcome-slot" />
    </div>
    <div className="hint-guide-welcome-actions" inert={waiting || undefined}>
      <p>{copy.body}<span className="hint-welcome-beta" role="status">{waking ? onboardingDetails[language].waking : onboardingDetails[language].beta}</span></p>
      <button type="button" onClick={onContinue} className="hint-onboarding-primary" data-testid="button-start-onboarding"><LocalizedText text="Begin" /><ArrowRight size={17} /></button>
      <LocalProfileSwitcher hideWhenEmpty />
    </div>
  </section>;
}
