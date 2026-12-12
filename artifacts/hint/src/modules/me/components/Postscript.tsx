import { useEffect, useRef, useState } from "react";
import { AlertCircle, ChevronDown, ChevronRight, Info, Mail, Handshake, ScrollText, ShieldCheck, Smartphone, Trash2, type LucideIcon } from "lucide-react";
import { Link } from "wouter";
import { useLanguage } from "../../../lib/i18n";
import { deleteHistory } from "../../../lib/clearHistory";
import { getAnonId } from "../../../lib/identity";
import { useServiceConsent } from "../../../lib/serviceConsent";
import { SERVICE_CONSENT_COPY } from "../../../lib/serviceConsentCopy";
import { ME_COPY } from "../meCopy";
import { noteHelpOpened, type HelpDestination } from "../helpReturn";
import { IconTile, SettingsRow } from "./SettingsList";
import { CopyReportRow } from "../../../components/app/FailureReport";
import { AppVersion } from "./AppVersion";
import { ConfirmQuestion } from "./ConfirmQuestion";

type StorageStatus = "synced" | "local" | "unsaved";

/**
 * The page closes with two plain groups, built like the settings above them:
 * privacy and data (where readings are kept, what is shared with the reading
 * and chart services, clearing history), then help, with one row for each of
 * the five help pages. Hint's seal and the sign-off are the last of the page.
 */
export function LetterClose({ onOpenStorage, onOpenServices, storageStatus }: { onOpenStorage: () => void; onOpenServices: () => void; storageStatus: StorageStatus }) {
  const { language, t } = useLanguage();
  const copy = ME_COPY[language];
  const [clearing, setClearing] = useState(false);
  const clearInFlight = useRef(false);
  const retryLocal = useRef<(() => Promise<void>) | null>(null);
  const [clearError, setClearError] = useState(false);
  // Clearing is asked about inside the page, in the reader's language, before anything is sent.
  const [asking, setAsking] = useState(false);
  const root = useRef<HTMLElement>(null);
  const returnFocus = useRef(false);
  const words = SERVICE_CONSENT_COPY[language];
  const { granted } = useServiceConsent();
  useEffect(() => {
    if (asking || !returnFocus.current) return;
    returnFocus.current = false;
    root.current?.querySelector<HTMLElement>('[data-testid="button-clear-history"]')?.focus();
  }, [asking]);

  async function clearHistory() {
    if (clearInFlight.current) return;
    clearInFlight.current = true;
    setClearing(true);
    setClearError(false);
    try {
      if (retryLocal.current) await retryLocal.current();
      else await deleteHistory(getAnonId());
      window.location.reload();
    } catch (error) {
      if (error instanceof Error && "retryLocal" in error && typeof error.retryLocal === "function") {
        retryLocal.current = error.retryLocal as () => Promise<void>;
      }
      setClearError(true);
    }
    finally { clearInFlight.current = false; setClearing(false); setAsking(false); }
  }

  const status = t(storageStatus === "synced" ? "quality.synced" : storageStatus === "local" ? "quality.savedLocal" : "quality.unsaved");
  const helpLinks: { id: HelpDestination; icon: LucideIcon; label: string; href: string }[] = [
    { id: "about", icon: Info, label: t("me.about"), href: "/about" },
    { id: "contact", icon: Mail, label: t("me.support"), href: "/contact" },
    { id: "privacy", icon: ShieldCheck, label: t("me.privacyPolicy"), href: "/privacy" },
    { id: "terms", icon: ScrollText, label: t("me.terms"), href: "/terms" },
    { id: "disclaimer", icon: AlertCircle, label: t("me.settings.disclaimerTitle"), href: "/disclaimer" },
  ];

  return <footer className="me-footer" ref={root}>
    <section className="me-section" aria-labelledby="me-data-heading">
      <div className="me-section-heading"><h2 id="me-data-heading">{copy.dataHeading}</h2></div>
      <div className="me-group me-data-rows">
        <button type="button" className="me-settings-row" onClick={onOpenStorage} data-testid="button-open-storage">
          <IconTile icon={Smartphone} />
          <span className="me-row-copy"><strong>{copy.device}</strong><span role="status" data-status={storageStatus}>{status}</span></span>
          <ChevronRight size={16} aria-hidden="true" />
        </button>
        <button type="button" className="me-settings-row" onClick={onOpenServices} data-testid="button-open-services">
          <IconTile icon={Handshake} />
          <span className="me-row-copy"><strong>{words.label}</strong><span role="status" data-granted={granted}>{granted ? words.allowed : words.notAllowed}</span></span>
          <ChevronRight size={16} aria-hidden="true" />
        </button>
        <details className="me-data-disclosure">
          <summary className="me-disclosure-summary"><IconTile icon={Trash2} /><span><strong>{copy.clearLabel}</strong><span>{copy.clearIntro}</span></span><ChevronDown size={16} aria-hidden="true" /></summary>
          {asking
            ? <ConfirmQuestion question={t("quality.clearConfirm")} confirmLabel={clearing ? copy.clearing : t("me.clearHistory")} cancelLabel={words.keepHistory}
                busy={clearing} confirmTestId="button-confirm-clear-history" onConfirm={() => void clearHistory()}
                onCancel={() => { returnFocus.current = true; setAsking(false); }} />
            : !retryLocal.current && <SettingsRow row={{ id: "clear-history", icon: Trash2, label: t("me.clearHistory"), detail: copy.clearDetail, danger: true, onClick: () => { setClearError(false); setAsking(true); } }} />}
          {(clearError || retryLocal.current) && <div role="alert" className="me-error">
            <p>{t(retryLocal.current ? "quality.clearLocalError" : "quality.clearError")}</p>
            <button type="button" onClick={() => void clearHistory()} disabled={clearing}>
              {t(retryLocal.current ? "quality.retryLocal" : "quality.retry")}
            </button>
          </div>}
        </details>
      </div>
    </section>

    <section className="me-section" aria-labelledby="me-help-heading">
      <div className="me-section-heading"><h2 id="me-help-heading">{copy.help}</h2></div>
      {/* One full-width row per help page: the same rows as the settings, not inline links. */}
      <nav className="me-help me-help-links me-group" aria-labelledby="me-help-heading">
        {helpLinks.map(link => <Link key={link.id} href={link.href} className="me-settings-row" data-help-row={link.id} onClick={() => noteHelpOpened(link.id)}>
          <IconTile icon={link.icon} />
          <span className="me-row-copy"><strong>{link.label}</strong></span>
          <ChevronRight size={16} aria-hidden="true" />
        </Link>)}
        <CopyReportRow />
      </nav>
    </section>

    <div className="me-signoff"><span className="me-signoff-seal" aria-hidden="true"><span>H</span></span><p>{copy.footer}</p><AppVersion /></div>
  </footer>;
}
