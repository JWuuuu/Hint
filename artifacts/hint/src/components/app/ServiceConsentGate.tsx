import { useFailureScreen } from "../../lib/mobile/failureReport";
import { useEffect, useRef, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { PenLine, Sparkles } from "lucide-react";
import { useLanguage } from "../../lib/i18n";
import { permissionPageOwns, useServiceConsent } from "../../lib/serviceConsent";
import { SERVICE_CONSENT_COPY } from "../../lib/serviceConsentCopy";
import "./service-consent.css";
// Keep both access screens styled before an immediate Skip.
import "./tester-invite.css";

/**
 * Nothing behind this gate is mounted until the person has agreed to share
 * with the reading and chart services, so no page can send to them first.
 */
export function ServiceConsentGate({ children }: { children: ReactNode }) {
  const { granted, allow } = useServiceConsent();
  const [location, navigate] = useLocation();
  if (!permissionPageOwns(location, granted)) return <>{children}</>;
  return <ServiceConsentScreen onAgree={allow} onNotNow={() => navigate("/app/profile")} />;
}

function ServiceConsentScreen({ onAgree, onNotNow }: { onAgree: () => void; onNotNow: () => void }) {
  useFailureScreen("consent");
  const { language, t } = useLanguage();
  const copy = SERVICE_CONSENT_COPY[language];
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => { title.current?.focus({ preventScroll: true }); }, []);

  return (
    <div className="hint-onboarding hint-consent fixed inset-0 z-[80] overflow-hidden" data-testid="service-consent">
      <div className="hint-onboarding-spotlight" aria-hidden />
      <div className="hint-onboarding-scroll hint-app-scroll relative z-10 mx-auto h-full w-full max-w-[430px] overflow-y-auto">
        <section className="hint-consent-page" aria-labelledby="hint-consent-title">
          <span className="hint-consent-seal" aria-hidden="true"><span>H</span></span>
          <h1 id="hint-consent-title" ref={title} tabIndex={-1}>{copy.title}</h1>
          <p className="hint-consent-body">{copy.body}</p>
          <ul className="hint-consent-list">
            <li><PenLine size={17} strokeWidth={1.6} aria-hidden="true" /><span>{copy.item1}</span></li>
            <li><Sparkles size={17} strokeWidth={1.6} aria-hidden="true" /><span>{copy.item2}</span></li>
          </ul>
          <p className="hint-consent-note">{copy.note}</p>
          <p className="hint-consent-links">
            <Link href="/privacy">{t("me.privacyPolicy")}</Link>
            <Link href="/terms">{t("me.terms")}</Link>
          </p>
          <div className="hint-consent-actions">
            <button type="button" className="hint-onboarding-primary" onClick={onAgree} data-testid="button-consent-agree">{copy.agree}</button>
            <button type="button" className="hint-consent-later" onClick={onNotNow} data-testid="button-consent-later" aria-describedby="hint-consent-later-detail">{copy.notNow}</button>
            <p id="hint-consent-later-detail" className="hint-consent-later-detail">{copy.notNowDetail}</p>
          </div>
        </section>
      </div>
    </div>
  );
}
