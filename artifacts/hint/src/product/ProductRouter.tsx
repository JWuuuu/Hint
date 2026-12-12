import { usePadPanes } from "../lib/mobile/padLayout";
import { LocalizedText } from "../lib/LocalizedText";
import { lazy, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { RouteLoader } from "./RouteLoader";
import { home, daily, tarot, astrology, ask, readings, profile, preloadRoom } from "./roomPreload";
import { afterPaint } from "../lib/preload";
import { roomPage } from "./roomPage";
import { useMotionPolicy } from "../lib/motionPolicy";
import { RedirectTo } from "../shared/navigation/RedirectTo";
import { profileAccessEnabled, roomClosed } from "../lib/releaseFeatures";

const HomeDashboard = roomPage(home, module => module.HomeDashboard);
const DailyPullView = roomPage(daily, module => module.DailyPullView);
const TarotRoom = roomPage(tarot, module => module.TarotRoom);
const AstrologyView = roomPage(astrology, module => module.AstrologyView);
const AskHint = roomPage(ask, module => module.AskHint);
const ReadingDetailView = roomPage(readings, module => module.ReadingDetailView);
const ReadingsView = roomPage(readings, module => module.ReadingsView);
const MeView = roomPage(profile, module => module.MeView);

const includeLogin = import.meta.env.MODE !== "mobile" || import.meta.env.VITE_HINT_SHOW_PROFILE_ACCESS === "1";
const LoginView = includeLogin && lazy(() => import("../modules/auth").then(module => ({ default: module.LoginView })));
const RoomsLibrary = lazy(() => import("../modules/rooms").then(module => ({ default: module.RoomsLibrary })));
const AnimalTarotView = lazy(() => import("../modules/animal-tarot").then(module => ({ default: module.AnimalTarotView })));
const includeClosedRooms = import.meta.env.MODE !== "mobile" || import.meta.env.VITE_HINT_SHOW_CLOSED_ROOMS === "1";
const CardCollectionView = includeClosedRooms && lazy(() => import("../modules/collection").then(module => ({ default: module.CardCollectionView })));
const CompatibilityView = lazy(() => import("../modules/features/CompatibilityView").then(module => ({ default: module.CompatibilityView })));
const DreamView = lazy(() => import("../modules/features/DreamView").then(module => ({ default: module.DreamView })));
const JournalView = lazy(() => import("../modules/features/JournalView").then(module => ({ default: module.JournalView })));
const PersonalitiesView = includeClosedRooms && lazy(() => import("../modules/features/PersonalitiesView").then(module => ({ default: module.PersonalitiesView })));

export const LEGACY_PRODUCT_ROUTES = [
  "/tarot",
  "/ask",
  "/rooms",
  "/readings",
  "/login",
  "/signup",
  "/me",
  "/astrology",
  "/compatibility",
  "/dream",
  "/journal",
  "/daily-pull",
  "/daily",
  "/animal-tarot",
  "/sky-deck",
  "/collection",
  "/profile",
  "/settings",
  "/personalities",
];

function currentPathWithSuffix() {
  if (typeof window === "undefined") return "/";
  const base = import.meta.env.BASE_URL.replace(/\/$/, "");
  const pathname = base && window.location.pathname.startsWith(`${base}/`) ? window.location.pathname.slice(base.length) : window.location.pathname;
  return `${pathname}${window.location.search}${window.location.hash}`;
}

function toAppPath(path: string) {
  if (path === "/" || path.startsWith("/?") || path.startsWith("/#")) return `/app${path.slice(1)}`;
  if (path === "/daily-pull" || path.startsWith("/daily-pull?") || path.startsWith("/daily-pull#")) {
    return `/app/daily${path.slice("/daily-pull".length)}`;
  }
  if (path === "/sky-deck" || path.startsWith("/sky-deck?") || path.startsWith("/sky-deck#")) {
    return `/app/daily${path.slice("/sky-deck".length)}`;
  }
  if (path === "/me" || path.startsWith("/me?") || path.startsWith("/me#")) {
    return `/app/profile${path.slice("/me".length)}`;
  }
  return path.startsWith("/app") ? path : `/app${path}`;
}

export function LegacyProductRedirect() {
  return <RedirectTo to={toAppPath(currentPathWithSuffix())} />;
}

function currentProductPath(location: string) {
  const pathname = location.split(/[?#]/, 1)[0]?.replace(/\/+$/, "") || "/";
  const productPath = pathname.startsWith("/app") ? pathname.slice("/app".length) || "/" : pathname;
  return productPath || "/";
}

export function ProductRouter() {
  const [location] = useLocation();
  const path = currentProductPath(location);
  const panes = usePadPanes();
  // Keep the list mounted while the selected letter changes.
  const route = panes && path.startsWith("/readings/") ? "/readings" : path;
  return <RouteLoader route={route}><ProductPage historyPanes={panes} /></RouteLoader>;
}

function ProductPage({ historyPanes }: { historyPanes: boolean }) {
  const [location] = useLocation();
  const path = currentProductPath(location);

  // This effect commits only once the actual room has rendered. Never warm
  // Tarot or Astrology behind the welcome animation, consent or tester code.
  const { pageVisible } = useMotionPolicy();
  useEffect(() => {
    if (!pageVisible) return;
    if (path === "/") return afterPaint(() => preloadRoom("/app/daily"));
    if (path === "/profile") return afterPaint(() => preloadRoom("/app/tarot"));
    return;
  }, [path, pageVisible]);

  if (roomClosed(path)) return <RedirectTo to="/app" />;
  if (path === "/") return <HomeDashboard />;
  if (path === "/daily") return <DailyPullView />;
  if (path === "/daily-pull" || path === "/sky-deck" || path.startsWith("/sky-deck/")) return <RedirectTo to="/app/daily" />;
  if (path === "/tarot" || path.startsWith("/tarot/")) return <TarotRoom />;
  if (path === "/animal-tarot" || path.startsWith("/animal-tarot/")) return <AnimalTarotView />;
  if (path === "/astrology") return <AstrologyView />;
  if (path === "/collection" && CardCollectionView) return <CardCollectionView />;
  if (path === "/profile") return <MeView />;
  if (path === "/profile/settings") return <MeView section="settings" />;
  if (path === "/settings") return <RedirectTo to="/app/profile/settings" />;
  if (path === "/me") return <RedirectTo to="/app/profile" />;
  if (path === "/ask") return <AskHint />;
  if (path === "/rooms") return <RoomsLibrary />;
  if (path.startsWith("/readings/")) return historyPanes ? <ReadingsView /> : <ReadingDetailView />;
  if (path === "/readings") return <ReadingsView />;
  if (path === "/login" || path === "/signup") return LoginView && profileAccessEnabled() ? <LoginView /> : <RedirectTo to="/app/profile" />;
  if (path === "/compatibility" || path.startsWith("/compatibility/")) return <CompatibilityView />;
  if (path === "/dream") return <DreamView />;
  if (path === "/journal") return <JournalView />;
  if (path === "/personalities" && PersonalitiesView) return <PersonalitiesView />;

  return (
    <div className="h-full overflow-y-auto px-6 pb-32 pt-[calc(2rem+var(--hint-safe-top))]" style={{ color: "var(--hint-text)" }}>
      <h1 className="font-serif text-[30px]"><LocalizedText text={"Page not found"} /></h1>
      <p className="mt-3 text-[14px]" style={{ color: "var(--hint-muted)" }}><LocalizedText text={"This page may have moved. Choose a room to continue."} /></p>
      <Link href="/app" className="mt-5 inline-flex min-h-11 items-center rounded-full border px-5"><LocalizedText text={"Back to Today"} /></Link>
    </div>
  );
}
