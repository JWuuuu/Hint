import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Orbit, PenLine } from "lucide-react";
import { useLanguage } from "../../../lib/i18n";
import { useServiceConsent } from "../../../lib/serviceConsent";
import { inviteWithdrawalPending, resumeInviteWithdrawal, withdrawServiceConsent } from "../../../lib/serviceConsentSync";
import { SERVICE_CONSENT_COPY } from "../../../lib/serviceConsentCopy";
import { ME_COPY } from "../meCopy";
import { ConfirmQuestion } from "./ConfirmQuestion";
import { IconTile } from "./SettingsList";

/**
 * The sharing choice, one step away from the personal page: which services
 * receive what, whether that is allowed, and the way to change it.
 */
export function ServicesPanel({ onBack }: { onBack: () => void }) {
  const { language } = useLanguage();
  const copy = ME_COPY[language];
  const words = SERVICE_CONSENT_COPY[language];
  const { consent, granted, allow } = useServiceConsent();
  const [asking, setAsking] = useState(false);
  // Shown until the server confirms this profile's Together invitations are closed.
  const [invitesOpen, setInvitesOpen] = useState(inviteWithdrawalPending);
  const [retrying, setRetrying] = useState(false);
  const retry = async () => {
    setRetrying(true);
    const closed = await resumeInviteWithdrawal();
    setRetrying(false);
    setInvitesOpen(closed === false);
  };
  // Opening Settings is one of the moments a waiting withdrawal is sent again.
  useEffect(() => { if (inviteWithdrawalPending()) void retry(); }, []);
  const withdrawButton = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);
  useEffect(() => {
    if (asking || !returnFocus.current) return;
    returnFocus.current = false;
    withdrawButton.current?.focus();
  }, [asking]);
  const since = granted && consent
    ? words.since.replace("{date}", new Intl.DateTimeFormat(language, { dateStyle: "medium" }).format(new Date(consent.at)))
    : words.offNote;

  return <section className="me-edit-page me-services-page" aria-labelledby="me-services-heading">
    <button type="button" onClick={onBack} className="me-back"><ArrowLeft size={17} aria-hidden="true" />{copy.back}</button>
    <header className="me-heading">
      <h1 id="me-services-heading" tabIndex={-1}>{words.label}</h1>
      <p>{words.intro}</p>
    </header>
    <div className="me-group me-services">
      <div className="me-service"><IconTile icon={PenLine} /><span className="me-row-copy"><strong>OpenAI</strong><span>{words.openai}</span></span></div>
      <div className="me-service"><IconTile icon={Orbit} /><span className="me-row-copy"><strong>AstrologyAPI</strong><span>{words.astrology}</span></span></div>
    </div>
    <div className="me-group me-choice" data-granted={granted}>
      <p className="me-choice-state" role="status"><strong>{granted ? words.allowed : words.notAllowed}</strong><span>{since}</span></p>
      {asking
        ? <ConfirmQuestion question={words.withdrawConfirm} confirmLabel={words.withdraw} cancelLabel={words.keep} confirmTestId="button-confirm-withdraw"
            onConfirm={() => { setAsking(false); void withdrawServiceConsent().then(closed => setInvitesOpen(!closed)); }}
            onCancel={() => { returnFocus.current = true; setAsking(false); }} />
        : <div className="me-choice-action">
            {granted
              ? <button type="button" ref={withdrawButton} className="me-secondary" data-danger="true" onClick={() => setAsking(true)}>{words.withdraw}</button>
              : <button type="button" className="me-primary" onClick={() => { allow(); setInvitesOpen(false); }} data-testid="button-allow-services">{words.allow}</button>}
          </div>}
      {invitesOpen && !granted && <div className="me-choice-alert" role="alert">
        <p>{words.invitesPending}</p>
        <button type="button" className="me-secondary" disabled={retrying} onClick={() => void retry()}>{words.invitesRetry}</button>
      </div>}
    </div>
  </section>;
}
