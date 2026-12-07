import { validBirthDate } from "../../lib/birthDetails";
import { LocalizedText, translateText } from "../../lib/LocalizedText";
import { useLanguage } from "../../lib/i18n";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useLocation } from "wouter";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  BriefcaseBusiness,
  Check,
  Clock3,
  Heart,
  Mail,
  MapPin,
  MoonStar,
  Sparkles,
  UserRound,
} from "lucide-react";
import { saveLocalAccount, useLocalAccount } from "../../lib/auth";
import { saveBirthProfileFromAccountProfile } from "../../lib/astro/userBirthProfile";
import { useProfile } from "../../lib/useProfile";
import { LocalProfileSwitcher } from "./LocalProfileSwitcher";
import { HintGuideSlot, useHintGuideEnabled, useHintGuideGesture, useHintGuideFrames } from "../mascot/HintGuide";
import { HintOnboardingBackdrop, HintOnboardingWelcome, onboardingGuideContext } from "../mascot/HintOnboarding";
import { markOnboardingComplete, onboardingIsComplete, useOnboardingResetRequested, withoutOnboardingReset } from "./onboardingState";
import { profileAccessEnabled } from "../../lib/releaseFeatures";

const ONBOARDING_PREFERENCES_KEY = "hint_onboarding_preferences_v1";

type OnboardingStep = "welcome" | "profile" | "focus" | "account";
type FocusChoice = "relationships" | "career" | "self" | "decision";

const STEPS: OnboardingStep[] = ["welcome", "profile", "focus", "account"];
const FOCUS_OPTIONS: Array<{ id: FocusChoice; label: string; detail: string; icon: typeof Heart }> = [
  { id: "relationships", label: "Love & relationships", detail: "Connection, boundaries, and closeness", icon: Heart },
  { id: "career", label: "Career & study", detail: "Direction, timing, and momentum", icon: BriefcaseBusiness },
  { id: "self", label: "Self & patterns", detail: "Emotions, habits, and inner growth", icon: MoonStar },
  { id: "decision", label: "A decision", detail: "See the situation from a clearer angle", icon: BookOpen },
];

const isValidBirthDate = validBirthDate;

function emailIsValid(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function OnboardingGate({ children }: { children: ReactNode }) {
  const guideEnabled = useHintGuideEnabled(), playGesture = useHintGuideGesture();
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const guideHasFrame = useRef(false);
  const [leavingWelcome, setLeavingWelcome] = useState(false);
  const formArrival = useRef<{ at: number | null } | null>(null);
  useHintGuideFrames(frame => {
    guideHasFrame.current = true;
    const arrival = formArrival.current;
    if (!arrival || !root.current) return;
    arrival.at ??= frame.state.clock;
    const elapsed = frame.state.clock - arrival.at;
    const smooth = (value: number) => { const t = Math.max(0, Math.min(1, value));return t * t * (3 - 2 * t); };
    const show = frame.state.reducedMotion ? 1 : smooth((elapsed - .40) / .42);
    root.current.style.setProperty("--form-opacity", String(show));
    root.current.style.setProperty("--form-offset", `${(1 - show) * 8}px`);
    root.current.style.setProperty("--welcome-exit", String(frame.state.reducedMotion ? 0 : 1 - smooth(elapsed / .18)));
    if (frame.state.reducedMotion || elapsed >= .85) { formArrival.current = null;setLeavingWelcome(false); }
  });
  useEffect(() => {
    if (!guideEnabled) { guideHasFrame.current = false;formArrival.current = null;setLeavingWelcome(false); }
  }, [guideEnabled]);
  const { language, t } = useLanguage();
  const [location, navigate] = useLocation();
  const account = useLocalAccount();
  const { anonId, profile, saveProfile, isSaving } = useProfile();
  const forceReset = useOnboardingResetRequested();
  const pathname = location.split(/[?#]/, 1)[0] ?? "";
  const isStandaloneAuth = pathname.endsWith("/login") || pathname.endsWith("/signup");
  const localAstrologyJourney = /^(?:\/app)?\/(?:astrology|compatibility)(?:\/|$)/.test(pathname);
  const [finished, setFinished] = useState(false);
  const [step, setStep] = useState<OnboardingStep>("welcome");
  const [name, setName] = useState("");
  const [birthMonth, setBirthMonth] = useState("");
  const [birthDay, setBirthDay] = useState("");
  const [birthYear, setBirthYear] = useState("");
  const [birthTime, setBirthTime] = useState("");
  const [birthPlace, setBirthPlace] = useState("");
  const [focus, setFocus] = useState<FocusChoice | null>(null);
  const [email, setEmail] = useState(account?.email ?? "");
  const [pendingCode, setPendingCode] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [useDifferentEmail, setUseDifferentEmail] = useState(false);
  const savingIdentity = useRef(false);
  const codeInput = useRef<HTMLInputElement>(null);
  const [codeRequests, setCodeRequests] = useState(0);
  // The email step makes a profile on this device only; builds leave it out with the rest of the sign-in preview.
  const accountStep = profileAccessEnabled();
  const steps = accountStep ? STEPS : STEPS.filter(item => item !== "account");

  const shouldShow = !isStandaloneAuth && !finished && (forceReset || !localAstrologyJourney && !onboardingIsComplete());

  useEffect(() => {
    // A replay requested after an earlier finish in this session starts over.
    if (!forceReset) return;
    setFinished(false);
    setStep("welcome");
  }, [forceReset]);

  useEffect(() => {
    if (guideEnabled && step !== "welcome") root.current?.querySelector<HTMLElement>(".hint-onboarding-step h1")?.focus({ preventScroll: true });
  }, [guideEnabled, step]);

  useLayoutEffect(() => {
    // The code field appears above the button that requested it, so Tab alone never reaches it.
    // Keyed to the request, not the code or the render: editing and re-renders leave focus alone.
    if (codeRequests) codeInput.current?.focus();
  }, [codeRequests]);

  useEffect(() => {
    if (!profile) return;
    setName((current) => current || profile.name || "");
    const [year = "", month = "", day = ""] = (profile.birthDate || "").split("-");
    setBirthYear((current) => current || year);
    setBirthMonth((current) => current || month);
    setBirthDay((current) => current || day);
    setBirthTime((current) => current || profile.birthTime || "");
    setBirthPlace((current) => current || profile.birthPlace || "");
  }, [profile]);

  useEffect(() => {
    if (account?.email) setEmail((current) => current || account.email || "");
  }, [account?.email]);

  function goBack() {
    if (savingIdentity.current) return;
    formArrival.current = null;setLeavingWelcome(false);
    setError(null);
    setPendingCode(null);
    setCode("");
    const index = steps.indexOf(step);
    setStep(steps[Math.max(0, index - 1)] ?? "welcome");
  }

  function continueFromWelcome() {
    if (guideEnabled && guideHasFrame.current) {
      formArrival.current = { at: null };setLeavingWelcome(true);
      root.current?.style.setProperty("--form-opacity", "0");
      root.current?.style.setProperty("--form-offset", "8px");
      root.current?.style.setProperty("--welcome-exit", "1");
    }
    setStep("profile");
  }

  async function saveIdentity() {
    if (savingIdentity.current) return;
    const birthDate = birthYear && birthMonth && birthDay ? `${birthYear}-${birthMonth}-${birthDay}` : "";
    if (!name.trim()) {
      setError("Tell us what you would like Hint to call you.");
      return;
    }
    if (!isValidBirthDate(birthDate)) {
      setError("Enter a complete birth date that is not in the future.");
      return;
    }

    setError(null);
    savingIdentity.current = true;
    try {
    await saveProfile({
      name: name.trim(),
      birthDate,
      birthTime: birthTime || undefined,
      birthPlace: birthPlace.trim() || undefined,
    });
    playGesture?.("nod");
    setStep("focus");
    } catch {
      setError("Your profile could not be saved. Keep your details here and try again.");
    } finally {
      savingIdentity.current = false;
    }
  }

  function saveFocus() {
    if (!focus) {
      setError("Choose one area to begin with.");
      return;
    }
    try {
      window.localStorage.setItem(ONBOARDING_PREFERENCES_KEY, JSON.stringify({ focus }));
    } catch {
      setError(t("quality.accountSaveFailed"));
      return;
    }
    setError(null);
    if (!accountStep) { finishOnboarding(""); return; }
    setStep("account");
  }

  function requestCode() {
    if (!emailIsValid(email)) {
      setError("Enter a valid email address.");
      return;
    }
    setPendingCode(String(Math.floor(100000 + Math.random() * 900000)));
    setCode("");
    setError(null);
    setCodeRequests((count) => count + 1);
  }

  function finishOnboarding(identifier = email) {
    try {
    if (identifier) {
      saveLocalAccount({
        provider: "email",
        identifier,
        email: identifier,
        name: name.trim() || profile?.name || account?.name,
        verifiedAt: new Date().toISOString(),
      });
    }
      markOnboardingComplete();
    } catch {
      setError(t("quality.accountSaveFailed"));
      return;
    }
    setFinished(true);
    // Consume a replay's `onboarding=reset` so app chrome stops treating the screen
    // as onboarding. `pathname` is router-relative, so the app base is preserved.
    const target = pathname.startsWith("/app") ? pathname : "/app";
    navigate(`${target}${withoutOnboardingReset(window.location.search)}${window.location.hash}`, { replace: true });
  }

  function verifyCode() {
    if (!pendingCode || code.trim() !== pendingCode) {
      setError("That code does not match. Try the six digits shown below.");
      return;
    }
    finishOnboarding(email.trim().toLowerCase());
  }

  if (!shouldShow) return <>{children}</>;
  const stepIndex = steps.indexOf(step);

  return (
    <div ref={root} className={`hint-onboarding fixed inset-0 z-[80] overflow-hidden${leavingWelcome ? " hint-guide-form-arrival" : ""}`} data-testid="onboarding-flow"
      onFocusCapture={event => { if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) setKeyboardOpen(true); }}
      onBlurCapture={event => { if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) setKeyboardOpen(false); }}>
      <div className="hint-onboarding-spotlight" aria-hidden />
      <div className="hint-onboarding-stars" aria-hidden>
        {Array.from({ length: 18 }, (_, index) => <i key={index} />)}
      </div>
      {guideEnabled && <HintOnboardingBackdrop />}

      <div className="hint-onboarding-scroll hint-app-scroll relative z-10 mx-auto h-full w-full max-w-[430px] overflow-y-auto">
        {step !== "welcome" ? (
          <header className="sticky top-0 z-20 flex items-center justify-between px-5 pb-3 pt-[calc(var(--hint-safe-top)+0.9rem)] backdrop-blur-xl">
            <button type="button" onClick={goBack} className="hint-onboarding-icon-button" aria-label={t("common.back")}>
              <ArrowLeft size={18} />
            </button>
            <div className="flex items-center gap-1.5" role="group" aria-label={t("quality.onboardingStep").replace("{step}", String(stepIndex))}>
              {steps.slice(1).map((_, index) => index + 1).map((item) => (
                <span key={item} className="h-1 rounded-full transition-all" style={{ width: item === stepIndex ? 28 : 7, background: item <= stepIndex ? "var(--hint-onboarding-progress-on, #7d596f)" : "var(--hint-onboarding-progress-off, rgba(74,54,68,0.16))" }} />
              ))}
            </div>
            <HintGuideSlot priority={110} context={onboardingGuideContext(step, keyboardOpen)} className={keyboardOpen ? "h-16 w-16 shrink-0" : "h-20 w-20 shrink-0"}
              fallback={<span className="grid size-10 place-items-center font-serif text-[15px] text-[#785c6e]">H</span>} />
          </header>
        ) : null}

        {(step === "welcome" || leavingWelcome) && guideEnabled ? <HintOnboardingWelcome leaving={leavingWelcome} replayIntro={forceReset} onContinue={continueFromWelcome} /> : step === "welcome" ? (
          <section className="flex min-h-full flex-col px-6 pb-[calc(var(--hint-safe-bottom)+1.5rem)] pt-[calc(var(--hint-safe-top)+1.4rem)]">
            <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-[0.22em] text-[#7a6673]">
              <span><LocalizedText text={"Hint"} /></span>
              <span><LocalizedText text={"Private by design"} /></span>
            </div>

            <div className="hint-onboarding-orbit-stage relative mx-auto mt-7 flex w-full flex-1 items-center justify-center">
              <div className="hint-onboarding-orbit hint-onboarding-orbit-one" aria-hidden />
              <div className="hint-onboarding-orbit hint-onboarding-orbit-two" aria-hidden />
              <span className="hint-onboarding-zodiac left-[8%] top-[24%]"><LocalizedText text={"LEO"} /></span>
              <span className="hint-onboarding-zodiac right-[3%] top-[42%]"><LocalizedText text={"PISCES"} /></span>
              <span className="hint-onboarding-zodiac bottom-[17%] left-[12%]"><LocalizedText text={"LIBRA"} /></span>
              <div className="hint-onboarding-card" role="img" aria-label={translateText("Hint card", language)}>
                <span className="text-[9px] font-bold uppercase tracking-[0.2em]"><LocalizedText text={"Hint"} /></span>
                <span className="font-serif text-[70px] leading-none">H</span>
                <Sparkles size={17} strokeWidth={1.45} />
              </div>
            </div>

            <div className="relative z-10 mt-2">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#9a7189]"><LocalizedText text={"A reading that starts with you"} /></p>
              <h1 className="mt-3 max-w-[350px] font-serif text-[42px] leading-[0.98] text-[#30252f]"><LocalizedText text={"A clearer signal, shaped around your sky."} /></h1>
              <p className="mt-4 max-w-[340px] text-[14px] leading-6 text-[#796d76]"><LocalizedText text={"Share only what changes the reading. Hint uses your birth date and one intention to make the experience personal."} /></p>
              <button type="button" onClick={() => setStep("profile")} className="hint-onboarding-primary mt-7" data-testid="button-start-onboarding"><LocalizedText text={" Begin "} /><ArrowRight size={17} />
              </button>
              <p className="mt-3 text-center text-[10.5px] text-[#9a8d95]"><LocalizedText text={"About 60 seconds"} /></p>
              <div className="mt-4"><LocalProfileSwitcher /></div>
            </div>
          </section>
        ) : null}

        {step === "profile" ? (
          <section className="hint-onboarding-step">
            <StepHeading eyebrow="Your sky" title="Start with the details that matter." body="Your date sets your sun sign. Birth time and city refine your rising sign and houses." />
            <div className="mt-8 grid gap-5">
              <OnboardingField label="What should Hint call you?" icon={UserRound}>
                <input value={name} onChange={(event) => setName(event.target.value)} placeholder={t("login.namePlaceholder")} autoComplete="name" data-testid="onboarding-name" />
              </OnboardingField>
              <label className="block min-w-0">
                <span className="mb-2 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.14em] text-[#796873]"><MoonStar size={13} strokeWidth={1.7} /><LocalizedText text={"Birthday"} /></span>
                <span className="hint-onboarding-date-grid">
                  <span className="hint-onboarding-input">
                    <select aria-label={t("quality.birthMonth")} value={birthMonth} onChange={(event) => setBirthMonth(event.target.value)} data-testid="onboarding-birth-month">
                      <option value=""><LocalizedText text={"Month"} /></option>
                      {Array.from({ length: 12 }, (_, index) => String(index + 1).padStart(2, "0")).map((month) => <option key={month} value={month}>{month}</option>)}
                    </select>
                  </span>
                  <span className="hint-onboarding-input">
                    <select aria-label={t("quality.birthDay")} value={birthDay} onChange={(event) => setBirthDay(event.target.value)} data-testid="onboarding-birth-day">
                      <option value=""><LocalizedText text={"Day"} /></option>
                      {Array.from({ length: 31 }, (_, index) => String(index + 1).padStart(2, "0")).map((day) => <option key={day} value={day}>{day}</option>)}
                    </select>
                  </span>
                  <span className="hint-onboarding-input">
                    <select aria-label={t("quality.birthYear")} value={birthYear} onChange={(event) => setBirthYear(event.target.value)} data-testid="onboarding-birth-year">
                      <option value=""><LocalizedText text={"Year"} /></option>
                      {Array.from({ length: new Date().getFullYear() - 1899 }, (_, index) => String(new Date().getFullYear() - index)).map((year) => <option key={year} value={year}>{year}</option>)}
                    </select>
                  </span>
                </span>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <OnboardingField label="Birth time" detail="Optional" icon={Clock3}>
                  <input type="time" value={birthTime} onChange={(event) => setBirthTime(event.target.value)} data-testid="onboarding-birthtime" />
                </OnboardingField>
                <OnboardingField label="Birth city" detail="Optional" icon={MapPin}>
                  <input value={birthPlace} onChange={(event) => setBirthPlace(event.target.value)} placeholder={translateText("City", language)} autoComplete="address-level2" data-testid="onboarding-birthplace" />
                </OnboardingField>
              </div>
            </div>
            <InlineError message={error} />
            <button type="button" onClick={() => void saveIdentity()} disabled={isSaving} className="hint-onboarding-primary mt-7" data-testid="button-save-onboarding-profile">
              <LocalizedText text={isSaving ? "Saving..." : "Continue"} /> <ArrowRight size={17} />
            </button>
            <p className="mt-4 text-[11px] leading-5 text-[#958890]"><LocalizedText text={"Time and city are optional. You can add or change them later from Profile."} /></p>
          </section>
        ) : null}

        {step === "focus" ? (
          <section className="hint-onboarding-step">
            <StepHeading eyebrow="One intention" title="What should Hint notice first?" body="Choose the area you want your first readings to lean toward. You can change this later." />
            <div className="mt-8 grid gap-3" role="radiogroup" aria-label={translateText("Reading focus", language)}>
              {FOCUS_OPTIONS.map((option) => {
                const Icon = option.icon;
                const selected = focus === option.id;
                return (
                  <button key={option.id} type="button" role="radio" aria-checked={selected} onClick={() => { setFocus(option.id); setError(null); }} className="hint-onboarding-choice" data-selected={selected ? "true" : "false"} data-testid={`onboarding-focus-${option.id}`}>
                    <span className="hint-onboarding-choice-icon"><Icon size={18} strokeWidth={1.7} /></span>
                    <span className="min-w-0 flex-1 text-left">
                      <span className="block text-[14px] font-semibold text-[#3d3039]"><LocalizedText text={option.label} /></span>
                      <span className="mt-0.5 block text-[11.5px] text-[#8a7a84]"><LocalizedText text={option.detail} /></span>
                    </span>
                    <span className="hint-onboarding-radio">{selected ? <Check size={13} /> : null}</span>
                  </button>
                );
              })}
            </div>
            <InlineError message={error} />
            <button type="button" onClick={saveFocus} className="hint-onboarding-primary mt-7" data-testid="button-save-onboarding-focus"><LocalizedText text={" Continue "} /><ArrowRight size={17} />
            </button>
          </section>
        ) : null}

        {step === "account" ? (
          <section className="hint-onboarding-step">
            <StepHeading eyebrow="Keep your space" title="Sign in to save your Hint." body="Your profile, readings, and preferences stay connected when you return." />
            {account?.email && !useDifferentEmail ? (
              <div className="mt-8">
                <button type="button" className="hint-onboarding-account" onClick={() => finishOnboarding(account.email)}>
                  <span className="hint-onboarding-choice-icon"><Mail size={18} /></span>
                  <span className="min-w-0 flex-1 text-left">
                    <span className="block text-[11px] uppercase tracking-[0.14em] text-[#9a7b8e]"><LocalizedText text={"Continue as"} /></span>
                    <span className="hint-onboarding-account-email mt-1 block [overflow-wrap:anywhere] text-[14px] font-semibold text-[#3d3039]">{account.email}</span>
                  </span>
                  <ArrowRight size={17} />
                </button>
                <button type="button" onClick={() => { setUseDifferentEmail(true); setEmail(""); setPendingCode(null); setCode(""); setError(null); }} className="mt-4 min-h-11 w-full py-2 text-[12px] font-semibold text-[#7d596f]"><LocalizedText text={"Use a different email"} /></button>
                <InlineError message={error} />
              </div>
            ) : (
              <div className="mt-8">
                <OnboardingField label="Email" icon={Mail}>
                  <input type="email" value={email} onChange={(event) => { setEmail(event.target.value); setPendingCode(null); setCode(""); setError(null); }} placeholder="you@example.com" autoComplete="email" inputMode="email" data-testid="onboarding-email" />
                </OnboardingField>
                {pendingCode ? (
                  <div className="mt-5">
                    <OnboardingField label="Six-digit code" icon={Sparkles}>
                      <input ref={codeInput} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="000000" inputMode="numeric" autoComplete="one-time-code" data-testid="onboarding-code" />
                    </OnboardingField>
                    <p className="mt-3 rounded-[8px] border border-[#d8c5ce] bg-white/45 px-4 py-3 text-[11.5px] leading-5 text-[#75656f]"><LocalizedText text={"Beta sign-in code: "} /><strong className="tracking-[0.18em] text-[#694b5d]">{pendingCode}</strong></p>
                  </div>
                ) : null}
                <InlineError message={error} />
                <button type="button" onClick={pendingCode ? verifyCode : requestCode} className="hint-onboarding-primary mt-7" data-testid="button-onboarding-auth">
                  <LocalizedText text={pendingCode ? "Verify & enter Hint" : "Send sign-in code"} /> <ArrowRight size={17} />
                </button>
                {pendingCode ? <button type="button" onClick={requestCode} className="mt-3 w-full py-2 text-[11.5px] font-semibold text-[#7d596f]"><LocalizedText text={"Send a new code"} /></button> : null}
              </div>
            )}
            <div className="mt-8 flex items-start gap-2.5 border-t border-[#d8cbd1] pt-5 text-[10.5px] leading-5 text-[#94858d]">
              <Check size={14} className="mt-0.5 shrink-0 text-[#8a687c]" />
              <p><LocalizedText text={"No password. No marketing questions. Only the details used to personalize and keep your readings."} /></p>
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}

function StepHeading({ eyebrow, title, body }: { eyebrow: string; title: string; body: string }) {
  return <div><p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#9a7189]"><LocalizedText text={eyebrow} /></p><h1 tabIndex={-1} className="mt-3 max-w-[350px] font-serif text-[38px] leading-[1.02] [overflow-wrap:anywhere] text-[#30252f] outline-none"><LocalizedText text={title} /></h1><p className="mt-4 max-w-[355px] text-[13.5px] leading-[1.7777777778] text-[#7e7179]"><LocalizedText text={body} /></p></div>;
}

function OnboardingField({ label, detail, icon: Icon, children }: { label: string; detail?: string; icon: typeof UserRound; children: ReactNode }) {
  return <label className="block min-w-0"><span className="mb-2 flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase tracking-[0.14em] text-[#796873]"><Icon size={13} strokeWidth={1.7} /><span className="flex-[1_1_min-content]"><LocalizedText text={label} /></span>{detail ? <span className="ml-auto text-[9px] font-medium normal-case tracking-normal text-[#a6969f]"><LocalizedText text={detail} /></span> : null}</span><span className="hint-onboarding-input">{children}</span></label>;
}

function InlineError({ message }: { message: string | null }) {
  return message ? <p role="alert" className="mt-4 text-[11.5px] font-medium leading-5 text-[#9a4f68]"><LocalizedText text={message} /></p> : null;
}
