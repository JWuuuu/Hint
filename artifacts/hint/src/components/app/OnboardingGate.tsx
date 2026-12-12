import { ReportScreen } from "../../lib/mobile/failureReport";
import { validBirthDate, NAME_LIMIT, CITY_LIMIT } from "../../lib/birthDetails";
import { LocalizedText, translateText } from "../../lib/LocalizedText";
import { useLanguage } from "../../lib/i18n";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useLocation } from "wouter";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock3,
  Mail,
  MapPin,
  MoonStar,
  Sparkles,
  UserRound,
} from "lucide-react";
import { saveLocalAccount, useLocalAccount } from "../../lib/auth";
import { useProfile } from "../../lib/useProfile";
import { onboardingDetails } from "./onboardingDetails";
import { LocalProfileSwitcher } from "./LocalProfileSwitcher";
import { HintGuideSlot, useHintGuideEnabled, useHintGuideGesture, useHintGuideFrames } from "../mascot/HintGuide";
import { HintOnboardingBackdrop, HintOnboardingWelcome, onboardingGuideContext } from "../mascot/HintOnboarding";
import { markOnboardingComplete, onboardingIsComplete, useOnboardingResetRequested, withoutOnboardingReset } from "./onboardingState";
import { isNativeShell } from "../../lib/mobile/runtime";
import { getInviteReadiness, prepareInviteConnection, subscribeInviteReadiness } from "../../lib/deviceSession";
import { afterPaint } from "../../lib/preload";
import { preloadRoom, testerGate } from "../../product/roomPreload";
import { profileAccessEnabled } from "../../lib/releaseFeatures";

type OnboardingStep = "welcome" | "profile" | "account";
const STEPS: OnboardingStep[] = ["welcome", "profile", "account"];

function daysInMonth(month: string, year: string) {
  // February 29 remains an option until the person has chosen their year.
  return month ? new Date(year.length === 4 ? Number(year) : 2000, Number(month), 0).getDate() : 31;
}

function emailIsValid(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function OnboardingGate({ children, accessStep }: {
  children: ReactNode;
  accessStep?: (profile: ReactNode, explore: () => boolean) => ReactNode;
}) {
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
  useEffect(() => {
    if (!leavingWelcome) return;
    // A paused or failed canvas must never leave a transparent form over the screen.
    const timer = window.setTimeout(() => {
      formArrival.current = null;
      setLeavingWelcome(false);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [leavingWelcome]);
  const { language, t } = useLanguage();
  const copy = onboardingDetails[language];
  const [location, navigate] = useLocation();
  const account = useLocalAccount();
  const { profile, saveProfile, isSaving } = useProfile({ localOnly: true });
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
  const days = daysInMonth(birthMonth, birthYear);
  const [birthdayProblem, setBirthdayProblem] = useState<{ field: "month" | "day" | "year"; message: string } | null>(null);
  const birthDate = birthYear && birthMonth && birthDay ? `${birthYear}-${birthMonth}-${birthDay}` : "";
  // Confirm the local calendar date without parsing it as midnight UTC.
  const birthday = Number(birthYear) >= 1900 && validBirthDate(birthDate)
    ? new Date(Number(birthYear), Number(birthMonth) - 1, Number(birthDay)).toLocaleDateString(language, { dateStyle: "long" })
    : "";
  const [birthTime, setBirthTime] = useState("");
  const [birthPlace, setBirthPlace] = useState("");
  const [email, setEmail] = useState(account?.email ?? "");
  const [pendingCode, setPendingCode] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [useDifferentEmail, setUseDifferentEmail] = useState(false);
  const nameInput = useRef<HTMLInputElement>(null);
  const monthInput = useRef<HTMLSelectElement>(null);
  const dayInput = useRef<HTMLSelectElement>(null);
  const yearInput = useRef<HTMLInputElement>(null);
  const cityInput = useRef<HTMLInputElement>(null);
  const savingIdentity = useRef(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const busy = savingProfile || isSaving;
  const codeInput = useRef<HTMLInputElement>(null);
  const [codeRequests, setCodeRequests] = useState(0);
  // The email step makes a profile on this device only; builds leave it out with the rest of the sign-in preview.
  const accountStep = profileAccessEnabled();
  const steps = accountStep ? STEPS : STEPS.filter(item => item !== "account");

  const shouldShow = !isStandaloneAuth && !finished && (forceReset || !localAstrologyJourney && !onboardingIsComplete());

  const readiness = useSyncExternalStore(subscribeInviteReadiness, getInviteReadiness, () => "idle");
  const started = useRef(false);
  const waking = readiness === "waking" || readiness === "checking";
  useEffect(() => {
    if (!shouldShow || forceReset || step !== "welcome" || started.current || !isNativeShell()) return;
    started.current = true;
    prepareInviteConnection();
  }, [shouldShow, forceReset, step]);

  useEffect(() => {
    if (!shouldShow || leavingWelcome) return;
    // Warm just the code form during the welcome. Today can wait until the
    // opening finishes and never mounts or makes requests before consent.
    if (step === "welcome") return afterPaint(testerGate.warm);
    if (step !== "profile") return;
    return afterPaint(() => preloadRoom(pathname === "/" ? "/app" : pathname));
  }, [shouldShow, step, leavingWelcome, pathname]);

  useEffect(() => {
    // A replay requested after an earlier finish in this session starts over.
    if (!forceReset) return;
    setFinished(false);
    setStep("welcome");
  }, [forceReset]);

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
    setBirthdayProblem(null);
    setPendingCode(null);
    setCode("");
    const index = steps.indexOf(step);
    setStep(steps[Math.max(0, index - 1)] ?? "welcome");
  }

  function continueFromWelcome() {
    if (!accessStep && guideEnabled && guideHasFrame.current) {
      formArrival.current = { at: null };setLeavingWelcome(true);
      root.current?.style.setProperty("--form-opacity", "0");
      root.current?.style.setProperty("--form-offset", "8px");
      root.current?.style.setProperty("--welcome-exit", "1");
    }
    setStep("profile");
  }

  function changeBirthday(month: string, year: string) {
    setBirthMonth(month);
    setBirthYear(year);
    if (Number(birthDay) > daysInMonth(month, year)) {
      setBirthDay("");
      setBirthdayProblem({ field: "day", message: copy.chooseDay });
    } else {
      setBirthdayProblem(null);
    }
    setError(null);
  }

  function birthdayField(field: "month" | "day" | "year") {
    if (birthdayProblem?.field !== field) return {};
    return { "aria-invalid": true, "aria-describedby": "hint-birthday-problem" };
  }

  async function saveIdentity() {
    if (savingIdentity.current) return;
    setBirthdayProblem(null);
    if (!name.trim()) {
      nameInput.current?.focus();
      setError("Tell us what you would like Hint to call you.");
      return;
    }
    if (name.trim().length > NAME_LIMIT) {
      nameInput.current?.focus();
      setError(copy.nameLimit);
      return;
    }
    if (birthMonth && birthDay && (birthYear.length !== 4 || Number(birthYear) < 1900)) {
      yearInput.current?.focus();
      setError(null);
      setBirthdayProblem({ field: "year", message: copy.enterYear });
      return;
    }
    if (!validBirthDate(birthDate)) {
      const field = !birthMonth ? "month" : !birthDay ? "day" : "year";
      ({ month: monthInput, day: dayInput, year: yearInput })[field].current?.focus();
      setError(null);
      setBirthdayProblem({ field, message: "Enter a complete birth date that is not in the future." });
      return;
    }

    if (birthPlace.trim().length > CITY_LIMIT) {
      cityInput.current?.focus();
      setError(copy.cityLimit);
      return;
    }

    setError(null);
    savingIdentity.current = true;
    setSavingProfile(true);
    try {
      await saveProfile({
        name: name.trim(),
        birthDate,
        birthTime: birthTime || undefined,
        birthPlace: birthPlace.trim() || undefined,
      });
      playGesture?.("nod");
      if (accountStep) setStep("account");
      else finishOnboarding("");
    } catch {
      setError("Your profile could not be saved. Keep your details here and try again.");
    } finally {
      savingIdentity.current = false;
      setSavingProfile(false);
    }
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
      return false;
    }
    setFinished(true);
    // Consume a replay's `onboarding=reset` so app chrome stops treating the screen
    // as onboarding. `pathname` is router-relative, so the app base is preserved.
    const target = pathname.startsWith("/app") ? pathname : "/app";
    navigate(`${target}${withoutOnboardingReset(window.location.search)}${window.location.hash}`, { replace: true });
    return true;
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

  const content = (
    <div ref={root} className={`hint-onboarding fixed inset-0 z-[80] overflow-hidden${leavingWelcome ? " hint-guide-form-arrival" : ""}`} data-testid="onboarding-flow"
      onFocusCapture={event => { if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) setKeyboardOpen(true); }}
      onBlurCapture={event => { if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) setKeyboardOpen(false); }}>
      <ReportScreen name="onboarding" />
      <div className="hint-onboarding-spotlight" aria-hidden />
      <div className="hint-onboarding-stars" aria-hidden>
        {Array.from({ length: 18 }, (_, index) => <i key={index} />)}
      </div>
      {guideEnabled && (step === "welcome" || leavingWelcome) && <HintOnboardingBackdrop />}

      <div className="hint-onboarding-scroll hint-app-scroll relative z-10 mx-auto h-full w-full max-w-[430px] overflow-y-auto">
        {step !== "welcome" ? (
          <header className="sticky top-0 z-20 flex items-center justify-between px-5 pb-3 pt-[calc(var(--hint-safe-top)+0.9rem)] backdrop-blur-xl">
            <button type="button" onClick={goBack} disabled={busy} className="hint-onboarding-icon-button" aria-label={t("common.back")}>
              <ArrowLeft size={18} />
            </button>
            {accountStep && <div className="flex items-center gap-1.5" role="progressbar" aria-valuemin={1} aria-valuemax={steps.length - 1} aria-valuenow={stepIndex}
              aria-label={translateText(step === "profile" ? "Your sky" : "Keep your space", language)}>
              {steps.slice(1).map((_, index) => index + 1).map((item) => (
                <span key={item} className="h-1 rounded-full transition-all" style={{ width: item === stepIndex ? 28 : 7, background: item <= stepIndex ? "var(--hint-onboarding-progress-on, #7d596f)" : "var(--hint-onboarding-progress-off, rgba(74,54,68,0.16))" }} />
              ))}
            </div>}
            <HintGuideSlot priority={110} context={onboardingGuideContext(step, keyboardOpen)} className={keyboardOpen ? "h-16 w-16 shrink-0" : "h-20 w-20 shrink-0"}
              fallback={<span className="grid size-10 place-items-center font-serif text-[15px] text-[#785c6e]">H</span>} />
          </header>
        ) : null}

        {(step === "welcome" || leavingWelcome) && guideEnabled ? <HintOnboardingWelcome leaving={leavingWelcome} replayIntro={forceReset} waking={waking} onContinue={continueFromWelcome} onSkip={() => setStep("profile")} /> : step === "welcome" ? (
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
              <p className="mt-4 max-w-[340px] text-[14px] leading-6 text-[#796d76]"><LocalizedText text={"Your date sets your sun sign. Birth time and city refine your rising sign and houses."} /></p>
              <p className="hint-welcome-beta" role="status">{waking ? copy.waking : copy.beta}</p>
              <button type="button" onClick={() => setStep("profile")} className="hint-onboarding-primary mt-7" data-testid="button-start-onboarding"><LocalizedText text={" Begin "} /><ArrowRight size={17} />
              </button>
              <p className="mt-3 text-center text-[10.5px] text-[#9a8d95]"><LocalizedText text={"About 60 seconds"} /></p>
              <div className="mt-4"><LocalProfileSwitcher hideWhenEmpty /></div>
            </div>
          </section>
        ) : null}

        {step === "profile" ? (
          <form className="hint-onboarding-step" noValidate onSubmit={event => { event.preventDefault(); void saveIdentity(); }}>
            <StepHeading eyebrow="Your sky" title={copy.title} body="Your date sets your sun sign. Birth time and city refine your rising sign and houses." />
            <fieldset disabled={busy} className="mt-8 grid min-w-0 gap-5">
              <OnboardingField label="What should Hint call you?" icon={UserRound}>
                <input ref={nameInput} value={name} maxLength={NAME_LIMIT} onChange={(event) => { setName(event.target.value); setError(null); }} placeholder={t("login.namePlaceholder")} autoComplete="name" data-testid="onboarding-name" />
              </OnboardingField>
              <fieldset className="min-w-0">
                <legend className="hint-onboarding-label mb-2 flex items-center gap-2 font-bold uppercase tracking-[0.14em]"><MoonStar size={13} strokeWidth={1.7} /><LocalizedText text={"Birthday"} /></legend>
                <span className="hint-onboarding-date-grid">
                  <span className="hint-onboarding-input">
                    <select ref={monthInput} {...birthdayField("month")} autoComplete="bday-month" aria-label={t("quality.birthMonth")} value={birthMonth} onChange={(event) => changeBirthday(event.target.value, birthYear)} data-testid="onboarding-birth-month">
                      <option value=""><LocalizedText text={"Month"} /></option>
                      {Array.from({ length: 12 }, (_, index) => String(index + 1).padStart(2, "0")).map((month) => <option key={month} value={month}>{month}</option>)}
                    </select>
                  </span>
                  <span className="hint-onboarding-input">
                    <select ref={dayInput} {...birthdayField("day")} autoComplete="bday-day" aria-label={t("quality.birthDay")} value={birthDay} onChange={(event) => { setBirthDay(event.target.value); setBirthdayProblem(null); setError(null); }} data-testid="onboarding-birth-day">
                      <option value=""><LocalizedText text={"Day"} /></option>
                      {Array.from({ length: days }, (_, index) => String(index + 1).padStart(2, "0")).map((day) => <option key={day} value={day}>{day}</option>)}
                    </select>
                  </span>
                  <span className="hint-onboarding-input">
                    <input
                      ref={yearInput} {...birthdayField("year")} inputMode="numeric" autoComplete="bday-year"
                      aria-label={t("quality.birthYear")} placeholder="YYYY" maxLength={4}
                      value={birthYear} data-testid="onboarding-birth-year"
                      onChange={(event) => changeBirthday(birthMonth, event.target.value.normalize("NFKC").replace(/\D/g, "").slice(0, 4))}
                    />
                  </span>
                </span>
                {birthdayProblem ? (
                  <p role="alert" id="hint-birthday-problem" className="hint-onboarding-note mt-2 font-semibold">
                    <LocalizedText text={birthdayProblem.message} />
                  </p>
                ) : birthday && <p role="status" className="hint-onboarding-note mt-2">{birthday}</p>}
              </fieldset>
              <div className="hint-birth-options grid grid-cols-2 gap-3">
                <OnboardingField label="Birth time" detail="Optional" icon={Clock3}>
                  <input type="time" value={birthTime} onChange={(event) => setBirthTime(event.target.value)} data-testid="onboarding-birthtime" />
                </OnboardingField>
                <OnboardingField label="Birth city" detail="Optional" icon={MapPin}>
                  <input ref={cityInput} value={birthPlace} maxLength={CITY_LIMIT} onChange={(event) => { setBirthPlace(event.target.value); setError(null); }} placeholder={translateText("City", language)} autoComplete="address-level2" data-testid="onboarding-birthplace" />
                </OnboardingField>
              </div>
            </fieldset>
            <p className="hint-onboarding-note mt-5">{copy.storage}</p>
            <InlineError message={error} />
            <button type="submit" disabled={busy} className="hint-onboarding-primary mt-4" data-testid="button-save-onboarding-profile">
              <LocalizedText text={busy ? "Saving..." : "Continue"} /> <ArrowRight size={17} />
            </button>
            <p className="hint-onboarding-note mt-4"><LocalizedText text={"Time and city are optional. You can add or change them later from Profile."} /></p>
          </form>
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
  return step === "profile" && accessStep ? accessStep(content, () => finishOnboarding("")) : content;
}

function StepHeading({ eyebrow, title, body }: { eyebrow: string; title: string; body: string }) {
  const heading = useRef<HTMLHeadingElement>(null);
  // The access screen can delay mounting the form after the welcome step changes.
  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, []);
  return <div><p className="hint-onboarding-label font-bold uppercase tracking-[0.2em]"><LocalizedText text={eyebrow} /></p><h1 ref={heading} tabIndex={-1} className="mt-3 max-w-[350px] font-serif text-[38px] leading-[1.02] [overflow-wrap:anywhere] text-[#30252f] outline-none"><LocalizedText text={title} /></h1><p className="hint-onboarding-body mt-4 max-w-[355px] text-[14px] leading-6"><LocalizedText text={body} /></p></div>;
}

function OnboardingField({ label, detail, icon: Icon, children }: { label: string; detail?: string; icon: typeof UserRound; children: ReactNode }) {
  return <label className="block min-w-0"><span className="hint-onboarding-label mb-2 flex flex-wrap items-center gap-2 font-bold uppercase tracking-[0.14em]"><Icon size={13} strokeWidth={1.7} /><span className="flex-[1_1_min-content]"><LocalizedText text={label} /></span>{detail ? <span className="ml-auto text-[11px] font-medium normal-case tracking-normal"><LocalizedText text={detail} /></span> : null}</span><span className="hint-onboarding-input">{children}</span></label>;
}

function InlineError({ message }: { message: string | null }) {
  return message ? <p role="alert" className="mt-4 text-[11.5px] font-medium leading-5 text-[#9a4f68]"><LocalizedText text={message} /></p> : null;
}
