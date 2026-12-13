import { getMobilePlatform } from "./lib/mobile/runtime";
import { afterPaint } from "./lib/preload";
import { lazy, useEffect, useState } from "react";
import { Switch, Route, Link, Router as WouterRouter } from "wouter";
import { LocalizedText } from "./lib/LocalizedText";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CrashReportPrompt } from "./components/app/CrashReportPrompt";
import { AppShell } from "./AppShell";
import { OnboardingGate } from "./components/app/OnboardingGate";
import { ServiceConsentGate } from "./components/app/ServiceConsentGate";
import { roomPage } from "./product/roomPage";
import { testerGate } from "./product/roomPreload";
import { PublicInvitationLanding, shouldShowPublicInvitationLanding } from "./components/app/PublicInvitationLanding";
import { DownloadLanding } from "./components/app/DownloadLanding";
import { LanguageProvider, type HintLanguage } from "./lib/i18n";
import { RouteLoader } from "./product/RouteLoader";
import { LEGACY_PRODUCT_ROUTES, LegacyProductRedirect, ProductRouter } from "./product/ProductRouter";
import { MotionPolicyProvider, useMotionPolicy } from "./lib/motionPolicy";
import { RoomVisitBoundary, guardRoomNavigation } from "./components/app/RoomVisitBoundary";
import { HintGuideProvider } from "./components/mascot/HintGuide";

const queryClient = new QueryClient();
const TesterInviteGate = roomPage(testerGate, module => module.TesterInviteGate);

// Keep the help screens and their page animations off the welcome path.
function helpPage(name: keyof typeof import("./modules/legal")) {
  const Page = lazy(() => import("./modules/legal").then(pages => ({ default: pages[name] })));
  return function HelpPage() {
    return <RouteLoader route={name} help><Page /></RouteLoader>;
  };
}

const PrivacyPolicyView = helpPage("PrivacyPolicyView");
const TermsView = helpPage("TermsView");
const DisclaimerView = helpPage("DisclaimerView");
const ContactView = helpPage("ContactView");
const AboutView = helpPage("AboutView");

function ProductRouteBoundary() {
  const [exploring, setExploring] = useState(false);
  if (shouldShowPublicInvitationLanding()) return <PublicInvitationLanding />;
  return (
    <OnboardingGate accessStep={(profile, explore) => (
      <RouteLoader route="tester">
        <TesterInviteGate onExplore={() => {
          if (!explore()) return false;
          setExploring(true);
          return true;
        }}>
          {profile}
        </TesterInviteGate>
      </RouteLoader>
    )}>
      <ServiceConsentGate>
        <RouteLoader route="tester">
          <TesterInviteGate exploring={exploring}>
            <ProductRouter />
          </TesterInviteGate>
        </RouteLoader>
      </ServiceConsentGate>
    </OnboardingGate>
  );
}

function AppReminders() {
  const { pageVisible } = useMotionPolicy();
  const [reminders, setReminders] = useState<typeof import("./components/app/ReminderSync")>();
  useEffect(() => {
    if (reminders || !pageVisible) return;
    // Sync the current owner and date after the first paint, even on a background launch.
    return afterPaint(() => {
      void import("./components/app/ReminderSync").then(setReminders)
        .catch(() => { /* Try again when Hint returns to the foreground. */ });
    });
  }, [reminders, pageVisible]);
  return reminders ? <reminders.ReminderSync /> : null;
}

function App({ initialLanguage }: { initialLanguage?: HintLanguage }) {
  return (
    <QueryClientProvider client={queryClient}>
      <LanguageProvider initialLanguage={initialLanguage}>
        <MotionPolicyProvider>
        {getMobilePlatform() === "ios" && <AppReminders />}
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")} aroundNav={guardRoomNavigation}>
          <RoomVisitBoundary>
          <HintGuideProvider>
          <AppShell>
            <Switch>
              <Route path="/" component={LegacyProductRedirect} />
              <Route path="/app" component={ProductRouteBoundary} />
              <Route path="/app/readings/:id" component={ProductRouteBoundary} />
              <Route path="/app/*" component={ProductRouteBoundary} />
              <Route path="/privacy" component={PrivacyPolicyView} />
              <Route path="/terms" component={TermsView} />
              <Route path="/disclaimer" component={DisclaimerView} />
              <Route path="/contact" component={ContactView} />
              <Route path="/about" component={AboutView} />
              <Route path="/download" component={DownloadLanding} />
              <Route path="/readings/:id" component={LegacyProductRedirect} />
              {LEGACY_PRODUCT_ROUTES.map((route) => (
                <Route key={route} path={route} component={LegacyProductRedirect} />
              ))}
              {LEGACY_PRODUCT_ROUTES.map((route) => (
                <Route key={`${route}/*`} path={`${route}/*`} component={LegacyProductRedirect} />
              ))}
              <Route path="*">
                <div className="hint-app-scroll h-full overflow-y-auto px-6 pb-32 pt-16" style={{ color: "var(--hint-text)" }}>
                  <h1 className="font-serif text-3xl"><LocalizedText text="Page not found" /></h1>
                  <p className="mt-3"><LocalizedText text="This page may have moved. Choose a room to continue." /></p>
                  <Link href="/app" className="mt-5 inline-flex min-h-11 items-center rounded-full border px-5"><LocalizedText text="Back to Today" /></Link>
                </div>
              </Route>
            </Switch>
          </AppShell>
          </HintGuideProvider>
          </RoomVisitBoundary>
        </WouterRouter>
        <CrashReportPrompt />
        </MotionPolicyProvider>
      </LanguageProvider>
    </QueryClientProvider>
  );
}

export default App;
