import { useRef, useState } from "react";
import { AlertCircle, ChevronDown, ChevronRight, Info, Mail, ScrollText, ShieldCheck, Smartphone, Trash2, type LucideIcon } from "lucide-react";
import { Link } from "wouter";
import { useLanguage } from "../../../lib/i18n";
import { deleteHistory } from "../../../lib/clearHistory";
import { getAnonId } from "../../../lib/identity";
import { ME_COPY } from "../meCopy";
import { noteHelpOpened, type HelpDestination } from "../helpReturn";
import { IconTile, SettingsRow } from "./SettingsList";

type StorageStatus = "synced" | "local" | "unsaved";

/**
 * The page closes with two plain groups, built like the settings above them:
 * your data (where readings are kept, clearing them), then help, with one row
 * for each of the five help pages. The sign-off is the last line of the page.
 */
export function LetterClose({ onOpenStorage, storageStatus }: { onOpenStorage: () => void; storageStatus: StorageStatus }) {
  const { language, t } = useLanguage();
  const copy = ME_COPY[language];
  const [clearing, setClearing] = useState(false);
  const clearInFlight = useRef(false);
  const [clearError, setClearError] = useState(false);

  async function clearHistory() {
    if (clearInFlight.current || !window.confirm(t("quality.clearConfirm"))) return;
    clearInFlight.current = true;
    setClearing(true);
    setClearError(false);
    try { await deleteHistory(getAnonId()); window.location.reload(); }
    catch { setClearError(true); }
    finally { clearInFlight.current = false; setClearing(false); }
  }

  const status = t(storageStatus === "synced" ? "quality.synced" : storageStatus === "local" ? "quality.savedLocal" : "quality.unsaved");
  const helpLinks: { id: HelpDestination; icon: LucideIcon; label: string; href: string }[] = [
    { id: "about", icon: Info, label: t("me.about"), href: "/about" },
    { id: "contact", icon: Mail, label: t("me.support"), href: "/contact" },
    { id: "privacy", icon: ShieldCheck, label: t("me.privacyPolicy"), href: "/privacy" },
    { id: "terms", icon: ScrollText, label: t("me.terms"), href: "/terms" },
    { id: "disclaimer", icon: AlertCircle, label: t("me.settings.disclaimerTitle"), href: "/disclaimer" },
  ];

  return <footer className="me-footer">
    <section className="me-section" aria-labelledby="me-data-heading">
      <div className="me-section-heading"><h2 id="me-data-heading">{copy.dataHeading}</h2></div>
      <div className="me-group me-data-rows">
        <button type="button" className="me-settings-row" onClick={onOpenStorage} data-testid="button-open-storage">
          <IconTile icon={Smartphone} />
          <span className="me-row-copy"><strong>{copy.device}</strong><span role="status" data-status={storageStatus}>{status}</span></span>
          <ChevronRight size={16} aria-hidden="true" />
        </button>
        <details className="me-data-disclosure">
          <summary className="me-disclosure-summary"><IconTile icon={Trash2} /><span><strong>{copy.clearLabel}</strong><span>{copy.clearIntro}</span></span><ChevronDown size={16} aria-hidden="true" /></summary>
          <SettingsRow row={{ id: "clear-history", icon: Trash2, label: clearing ? t("profile.keeping") : t("me.clearHistory"), detail: copy.clearDetail, danger: true, disabled: clearing, onClick: () => void clearHistory() }} />
          {clearError && <div role="alert" className="me-error"><p>{t("quality.clearError")}</p><button type="button" onClick={() => void clearHistory()} disabled={clearing}>{t("quality.retry")}</button></div>}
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
      </nav>
    </section>

    <div className="me-signoff"><span aria-hidden="true">✧</span><p>{copy.footer}</p></div>
  </footer>;
}
