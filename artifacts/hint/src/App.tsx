import { Switch, Route, Link, Router as WouterRouter } from "wouter";
import { LocalizedText } from "./lib/LocalizedText";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AppShell } from "./AppShell";
import { OnboardingGate } from "./components/app/OnboardingGate";
import { ServiceConsentGate } from "./components/app/ServiceConsentGate";
import { TesterInviteGate } from "./components/app/TesterInviteGate";
import { PublicInvitationLanding, shouldShowPublicInvitationLanding } from "./components/app/PublicInvitationLanding";
import { DownloadLanding } from "./components/app/DownloadLanding";
import { LanguageProvider } from "./lib/i18n";
import { AboutView, ContactView, DisclaimerView, PrivacyPolicyView, TermsView } from "./modules/legal";
import { LEGACY_PRODUCT_ROUTES, LegacyProductRedirect, ProductRouter } from "./product/ProductRouter";
import { MotionPolicyProvider } from "./lib/motionPolicy";
import { RoomVisitBoundary, guardRoomNavigation } from "./components/app/RoomVisitBoundary";
import { HintGuideProvider } from "./components/mascot/HintGuide";

const queryClient = new QueryClient();

function ProductRouteBoundary() {
  if (shouldShowPublicInvitationLanding()) return <PublicInvitationLanding />;
  return (
    <OnboardingGate>
      <ServiceConsentGate>
        <TesterInviteGate>
          <ProductRouter />
        </TesterInviteGate>
      </ServiceConsentGate>
    </OnboardingGate>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <LanguageProvider>
        <MotionPolicyProvider>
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
        </MotionPolicyProvider>
      </LanguageProvider>
    </QueryClientProvider>
  );
}

export default App;
