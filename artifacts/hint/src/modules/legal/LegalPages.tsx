import "./legal-reading.css";
import { createContext, useContext, useEffect, useRef, type ReactNode } from "react";
import { Link } from "wouter";
import { ChevronRight, Info, Mail, ShieldCheck, ScrollText } from "lucide-react";
import { ACCENT, GLASS } from "../hold/atmosphere";
import { AppScreen, GlassPanel, ScreenHeader, SectionLabel } from "../../components/app/AppChrome";
import { CONTACT_EMAIL } from "../../components/LegalNotice";
import { useLanguage } from "../../lib/i18n";
import { RELEASE_COPY } from "../../lib/releaseCopy";
import { ME_COPY } from "../me/meCopy";
import { clearHelpOpened, noteHelpLeft, noteHelpOpened, openedFromApp, type HelpDestination } from "../me/helpReturn";

function useLegalLanguage() {
  const { t, language } = useLanguage();
  return { t: (key: string) => RELEASE_COPY[language][key] ?? t(key), settings: ME_COPY[language].settings };
}

function LegalText({ children }: { children: string }) {
  return (
    <p className="font-sans text-[13px] leading-relaxed" style={{ color: GLASS.muted }}>
      {children}
    </p>
  );
}

function LegalList({ items }: { items: string[] }) {
  return (
    <ul className="flex flex-col gap-3">
      {items.map((item) => (
        <li key={item} className="flex gap-3 font-sans text-[13px] leading-relaxed" style={{ color: GLASS.muted }}>
          <span className="mt-2 h-1 w-1 shrink-0 rounded-full" style={{ background: ACCENT.gold }} />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

/** The page being read, so its own row is left out of the list below it. */
const HelpPage = createContext<HelpDestination | null>(null);

/**
 * A help page as an app screen. Opened from inside the app, focus lands on
 * its title; leaving it tells Your space which help row to return to.
 */
function LegalScreen({ id, children }: { id: HelpDestination; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let frame = 0;
    if (openedFromApp(id)) frame = requestAnimationFrame(() => {
      clearHelpOpened();
      const title = root.current?.querySelector<HTMLElement>("h1");
      if (!title) return;
      title.tabIndex = -1;
      title.focus({ preventScroll: true });
    });
    return () => { cancelAnimationFrame(frame); noteHelpLeft(id); };
  }, [id]);
  return (
    <AppScreen>
      <div
        ref={root}
        className="hint-help-screen"
        data-help-screen={id}
        onClickCapture={event => { if (event.target instanceof Element && event.target.closest('a[href$="/app/profile/settings"]')) noteHelpLeft(id); }}
      >
        <HelpPage.Provider value={id}>{children}</HelpPage.Provider>
      </div>
    </AppScreen>
  );
}

/** The other help pages, as one grouped list of full-width rows. */
function LegalLinks() {
  const { t } = useLegalLanguage();
  const { language } = useLanguage();
  const current = useContext(HelpPage);
  const items: { id: HelpDestination; href: string; label: string }[] = [
    { id: "about", href: "/about", label: t("legal.aboutTitle") },
    { id: "privacy", href: "/privacy", label: t("me.privacyPolicy") },
    { id: "terms", href: "/terms", label: t("me.terms") },
    { id: "disclaimer", href: "/disclaimer", label: t("legal.disclaimerTitle") },
    { id: "contact", href: "/contact", label: t("me.contact") },
  ];
  return (
    <nav className="hint-help-more mt-8" aria-label={ME_COPY[language].help}>
      <SectionLabel>{ME_COPY[language].help}</SectionLabel>
      <div className="hint-help-more-list overflow-hidden rounded-[18px]" style={{ background: "rgba(255,255,255,0.045)", border: `1px solid ${GLASS.border}` }}>
        {items.filter(item => item.id !== current).map((item, index) => (
          <Link
            key={item.id}
            href={item.href}
            onClick={() => noteHelpOpened(item.id)}
            className="flex min-h-[52px] items-center justify-between gap-3 px-4 py-2 font-sans text-[14px] leading-snug transition-opacity active:opacity-70 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2"
            style={{ color: GLASS.text, borderTop: index ? `1px solid ${GLASS.border}` : undefined }}
          >
            <span className="min-w-0">{item.label}</span>
            <ChevronRight size={16} aria-hidden="true" className="shrink-0" style={{ color: GLASS.muted }} />
          </Link>
        ))}
      </div>
    </nav>
  );
}

function DisclaimerPanel() {
  const { t } = useLegalLanguage();
  return (
    <GlassPanel hero className="mb-6">
      <p className="font-serif text-[16px] leading-snug" style={{ color: GLASS.text }}>
        {t("legal.disclaimer")}
      </p>
    </GlassPanel>
  );
}

export function PrivacyPolicyView() {
  const { t, settings } = useLegalLanguage();
  return (
    <LegalScreen id="privacy">
      <div className="hint-legal-reading">
      <ScreenHeader
        eyebrow={t("legal.eyebrow")}
        title={t("me.privacyPolicy")}
        subtitle={t("legal.privacySubtitle")}
        sigil={ShieldCheck}
        backHref="/app/profile/settings"
        backLabel={settings}
      />
      <DisclaimerPanel />

      <section className="mb-6">
        <SectionLabel>{t("legal.privacyBasics")}</SectionLabel>
        <GlassPanel>
          <LegalList
            items={[
              t("legal.privacy.item1"),
              t("legal.privacy.item2"),
              t("legal.privacy.item5"),
              t("legal.privacy.item6"),
              t("legal.privacy.item7"),
              t("legal.privacy.item3"),
              t("legal.privacy.item8"),
              t("legal.privacy.item4"),
            ]}
          />
        </GlassPanel>
      </section>

      <LegalLinks />
      </div>
    </LegalScreen>
  );
}

export function AboutView() {
  const { t, settings } = useLegalLanguage();
  return (
    <LegalScreen id="about">
      <div className="hint-legal-reading hint-legal-about">
      <ScreenHeader
        eyebrow={t("legal.aboutEyebrow")}
        title={t("legal.aboutTitle")}
        subtitle={t("legal.aboutSubtitle")}
        sigil={Info}
        backHref="/app/profile/settings"
        backLabel={settings}
      />
      <DisclaimerPanel />

      <section className="mb-6">
        <SectionLabel>{t("legal.whatHintIs")}</SectionLabel>
        <GlassPanel>
          <LegalList
            items={[
              t("legal.about.item1"),
              t("legal.about.item2"),
              t("legal.about.item3"),
              t("legal.about.item4"),
            ]}
          />
        </GlassPanel>
      </section>

      <LegalLinks />
      </div>
    </LegalScreen>
  );
}

export function TermsView() {
  const { t, settings } = useLegalLanguage();
  return (
    <LegalScreen id="terms">
      <div className="hint-legal-reading">
      <ScreenHeader
        eyebrow={t("legal.eyebrow")}
        title={t("me.terms")}
        subtitle={t("legal.termsSubtitle")}
        sigil={ScrollText}
        backHref="/app/profile/settings"
        backLabel={settings}
      />
      <DisclaimerPanel />

      <section className="mb-6">
        <SectionLabel>{t("legal.useOfHint")}</SectionLabel>
        <GlassPanel>
          <LegalList
            items={[
              t("legal.terms.item1"),
              t("legal.terms.item2"),
              t("legal.terms.item3"),
              t("legal.terms.item4"),
            ]}
          />
        </GlassPanel>
      </section>

      <LegalLinks />
      </div>
    </LegalScreen>
  );
}

export function DisclaimerView() {
  const { t, settings } = useLegalLanguage();
  return (
    <LegalScreen id="disclaimer">
      <div className="hint-legal-reading">
      <ScreenHeader
        eyebrow={t("legal.eyebrow")}
        title={t("legal.disclaimerTitle")}
        subtitle={t("legal.disclaimerSubtitle")}
        sigil={ShieldCheck}
        backHref="/app/profile/settings"
        backLabel={settings}
      />
      <DisclaimerPanel />

      <section className="mb-6">
        <SectionLabel>{t("legal.useBoundaries")}</SectionLabel>
        <GlassPanel>
          <LegalList
            items={[
              t("legal.disclaimer.item1"),
              t("legal.disclaimer.item2"),
              t("legal.disclaimer.item3"),
              t("legal.disclaimer.item4"),
            ]}
          />
        </GlassPanel>
      </section>

      <LegalLinks />
      </div>
    </LegalScreen>
  );
}

export function ContactView() {
  const { t, settings } = useLegalLanguage();
  return (
    <LegalScreen id="contact">
      <ScreenHeader
        eyebrow={t("me.support")}
        title={t("me.contact")}
        subtitle={t("legal.contactSubtitle")}
        sigil={Mail}
        backHref="/app/profile/settings"
        backLabel={settings}
      />
      <DisclaimerPanel />

      <section className="mb-6">
        <SectionLabel>{t("legal.contactEmail")}</SectionLabel>
        <GlassPanel>
          <LegalText>
            {t("legal.contactBody")}
          </LegalText>
          <a
            href={`mailto:${CONTACT_EMAIL}`}
            className="mt-5 inline-flex min-h-11 w-full items-center justify-center rounded-[8px] px-3 py-2 text-center font-serif text-[12px] uppercase tracking-[0.24em] transition-opacity hover:opacity-90"
            style={{
              background: "var(--hint-teal-action-bg, rgba(100,156,158,0.16))",
              border: "1px solid var(--hint-teal-action-border, rgba(100,156,158,0.32))",
              color: "var(--hint-teal-action-text, rgba(150,206,208,0.95))",
            }}
          >
            {t("legal.emailSupport")}
          </a>
        </GlassPanel>
      </section>

      <LegalLinks />
    </LegalScreen>
  );
}
