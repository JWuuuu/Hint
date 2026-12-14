import App from "./App";
import { getAnonId, captureIdentityContext } from "./lib/identity";
import { getDailyTarotDay } from "./lib/dailyReceipts";
import ScreenshotPage from "./modules/screenshot/ScreenshotPage";
import "./modules/screenshot/screenshot.css";
import { ReceiptShareDialog } from "./modules/receipt-printer/ReceiptShareDialog";
import { TarotVoiceConversation } from "./modules/tarot/components/TarotVoiceConversation";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Router } from "wouter";
import { LanguageProvider, prepareLanguage } from "./lib/i18n";
import { configureMobileRuntime } from "./lib/mobile/runtime";
import { initializeLocalIdentity } from "./lib/identity";
import { AppShell } from "./AppShell";
import { MotionPolicyProvider } from "./lib/motionPolicy";
import { RoomVisitBoundary } from "./components/app/RoomVisitBoundary";
import { markRoomVisitStarted } from "./components/app/roomVisits";
import { HintGuideProvider } from "./components/mascot/HintGuide";
import { saveActiveTarotSession, clearActiveTarotSession } from "./modules/tarot/logic/activeTarotSession";
import { createHiddenDeck } from "./modules/tarot/logic/createHiddenDeck";
import { saveLocalTarotReading } from "./modules/readings/localTarotReadings";
import { ProductRouter } from "./product/ProductRouter";
import { ServiceConsentGate } from "./components/app/ServiceConsentGate";
import { setServiceConsent } from "./lib/serviceConsent";
import { AboutView } from "./modules/legal";
import "./index.css";
import "./lib/mobile/ios-layout.css";
import "./lib/mobile/ipad.css";
import "./lib/mobile/dynamic-type.css";
const pause = (n) => new Promise((r) => setTimeout(r, n));
const root = createRoot(document.getElementById("root"));
const el = (s) => document.querySelector(s);
const test = (id) => el('[data-testid="' + id + '"]');
const question = "What would help me make more time for my friends this week?";
const deck = createHiddenDeck();
const cards = ["17-star", "19-sun", "6-lovers"].map((id, i) => ({
  ...deck.find((c) => c.cardId === id),
  orientation: "upright",
  positionLabel: ["Past", "Present", "Future"][i],
}));
let ready = false;
const fetchAsset = window.fetch.bind(window);
window.fetch = async (path, init) => {
  const url = new URL(path?.url || path, location.href);
  if (!/^https?:/.test(url.protocol) && !url.pathname.startsWith("/api/")) return fetchAsset(path, init);
  const today = getDailyTarotDay();
  if (url.pathname === "/api/daily-receipts/get-or-create")
    return Response.json({
      id: "today",
      dailyKey: today,
      featureType: "daily-card",
      assignedCardId: "17-star",
      openedAt: null,
      serverTime: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 86400000).toISOString(),
    });
  if (url.pathname === "/api/daily-pull")
    return Response.json({ anonId: getAnonId(), pullDate: today, cardId: "17-star", isFlipped: false, note: "" });
  if (url.pathname === "/api/reading-days") return Response.json([]);
  if (url.pathname === "/api/readyz")
    return Response.json({ status: ready ? "ready" : "unavailable" }, { status: ready ? 200 : 503 });
  if (url.pathname === "/api/device-sessions" && ready)
    return Response.json({ token: "a".repeat(64), ownerId: "fixture", expiresAt: "2099-01-01" });
  return Response.json({}, { status: 503 });
};
async function find(selector: string) {
  for (let i = 0; i < 130; i++) {
    const item = document.querySelector(selector);
    if (item) return item;
    await pause(50);
  }
  throw new Error("Missing " + selector);
}
const selected = import.meta.env.VITE_AUDIT_SCREENS?.split(",");
async function capture(name: string, delay = 440) {
  if (selected && !selected.includes(name) && name !== "done" && name !== "error") return;
  await pause(delay);
  await document.fonts.ready;
  const html = document.documentElement;
  const scale = html.style.getPropertyValue("--hint-type-scale");
  const controls = [
    ...document.querySelectorAll(
      "button, [role=button], [role=tab], h1, h2, a, input, textarea, select, label, [role=menuitem]",
    ),
  ]
    .filter((e) => e.offsetWidth > 0 && !e.closest("[aria-hidden=true],[inert]"))
    .map((e) => {
      const b = e.getBoundingClientRect();
      return {
        role: e.getAttribute("role") || e.tagName,
        name: e.getAttribute("aria-label") || e.innerText.slice(0, 70),
        hint: e.dataset.testid || "",
        rect: [b.x, b.y, b.width, b.height].map(Math.round),
        color: getComputedStyle(e).color,
      };
    });
  return new Promise((resolve) => {
    window.auditNext = resolve;
    window.webkit.messageHandlers.audit.postMessage({
      name,
      theme: html.dataset.hintTheme || "",
      scale,
      controls,
      width: innerWidth,
      height: innerHeight,
      text: document.body.innerText.slice(0, 550),
    });
  });
}

async function run() {
  localStorage.clear();
  sessionStorage.clear();
  configureMobileRuntime();
  const theme = window.auditTheme;
  localStorage.setItem("hint-language", "en");
  localStorage.setItem("hint-theme", theme);
  localStorage.setItem("hint_launch_seen_v2", "1");
  await initializeLocalIdentity();
  const language = await prepareLanguage();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const help = { about: AboutView };
  history.replaceState({}, "", "/app");
  root.render(<App initialLanguage={language} />);
  await find(".hint-guide-welcome");
  await capture("welcome", 3150);
  test("button-start-onboarding").click();
  await find('[data-testid="button-tester-later"]');
  await capture("tester", 600);
  root.render(null);
  await pause(120);
  ready = true;
  localStorage.setItem("hint_onboarding_complete_v3", "1");
  async function screen(path, tag, delay = 670, phase = null) {
    root.render(null);
    await pause(65);
    localStorage.setItem("hint-theme", theme);
    history.replaceState({}, "", help[path] ? "/" + path : "/app" + (path ? "/" + path : ""));
    setServiceConsent(tag !== "consent");
    markRoomVisitStarted(path.split("/")[0]);
    if (path === "tarot") {
      clearActiveTarotSession();
      if (phase)
        saveActiveTarotSession({
          phase,
          question,
          spreadId: "three",
          focusLabel: "Three cards",
          design: {
            id: "rose",
            label: "Rose Veil",
            mood: "Quiet",
            deckStyleId: "rose",
            backStyle: "rose",
            cardBackId: "01_Final_Eight_Set/02_Moon_Tide_Lavender_Gold.png",
            cardArtId: "hint-classic",
            backgroundId: "stars",
            background: "var(--tarot-room-stars-surface)",
            glow: "#fff",
          },
          selectedCards: ["reveal", "reading"].includes(phase) ? cards : [],
          revealedIds: phase === "reading" ? cards.map((c) => c.visualId) : [],
          deck,
        });
    }
    const Page = help[path] || ProductRouter;
    root.render(
      <QueryClientProvider client={client}>
        <LanguageProvider initialLanguage={language}>
          <MotionPolicyProvider>
            <Router>
              <RoomVisitBoundary>
                <HintGuideProvider>
                  <AppShell>
                    {help[path] ? (
                      <Page />
                    ) : (
                      <ServiceConsentGate>
                        <Page />
                      </ServiceConsentGate>
                    )}
                  </AppShell>
                </HintGuideProvider>
              </RoomVisitBoundary>
            </Router>
          </MotionPolicyProvider>
        </LanguageProvider>
      </QueryClientProvider>,
    );
    await capture(tag, delay);
  }

  await screen("", "consent");
  await screen("", "today", 1050);
  await screen("daily", "daily");
  await screen("astrology?tab=signs", "astrology");
  await screen("ask", "ask", 850);
  root.render(
    <LanguageProvider initialLanguage={language}>
      <MotionPolicyProvider>
        <Router>
          <HintGuideProvider>
            <main className="relative h-dvh w-full">
              <TarotVoiceConversation
                busy={false}
                playback={{ id: null, status: "idle", play: async () => true, stop: () => {} }}
                onClose={() => {}}
                onSend={async () => null}
              />
            </main>
          </HintGuideProvider>
        </Router>
      </MotionPolicyProvider>
    </LanguageProvider>,
  );
  await capture("voice", 1050);
  const { reading } = saveLocalTarotReading({
    id: "tarot-sample",
    spreadType: "three",
    spreadLabel: "Three cards",
    question,
    shortAnswer: "Make room for a small invitation.",
    questionMeaning: "Leave a little space for the people you love.",
    cardMeanings: ["A little hope.", "The joy of company.", "A choice you can make."],
    cards,
    interpretationStatus: "local",
  });
  await screen("readings", "history", 1250);

  await screen("journal", "journal");
  await screen("profile", "profile");
  test("button-edit-profile")?.click();
  await capture("edit");
  await screen("profile/settings", "settings");
  await screen("about", "help");
  await screen("rooms", "rooms");
  await screen("tarot", "question", 1050);
  await screen("tarot", "room", 950, "design");
  await screen("tarot", "pick", 1350, "pick");
  await screen("tarot", "reveal", 1200, "reveal");
  await screen("tarot", "reading", 1650, "reading");
  const source = { kind: "tarot", reading };
  async function cover(child) {
    root.render(null);
    await pause(140);
    history.replaceState({}, "", "/app/tarot");
    localStorage.setItem("hint-theme", theme);
    root.render(
      <QueryClientProvider client={client}>
        <LanguageProvider initialLanguage={language}>
          <MotionPolicyProvider>
            <Router>
              <RoomVisitBoundary>
                <HintGuideProvider>
                  <AppShell>{child}</AppShell>
                </HintGuideProvider>
              </RoomVisitBoundary>
            </Router>
          </MotionPolicyProvider>
        </LanguageProvider>
      </QueryClientProvider>,
    );
  }
  await cover(<ReceiptShareDialog source={source} onClose={() => {}} />);
  await pause(980);
  const skip = el(".receipt-share-dialog .receipt-share-skip");
  if (skip && !skip.hasAttribute("aria-expanded")) skip.click();
  await capture("receipt", 870);

  const sample = {
    id: "sample",
    receipt: { source },
    shared: null,
    identity: captureIdentityContext(),
    clearVersion: "",
  };
  await cover(<ScreenshotPage shot={sample} received={null} onClose={() => {}} />);
  await capture("share", 1250);
  await capture("done", 10);
}
run().catch((error) => {
  document.body.innerText = String(error);
  capture("error");
});
