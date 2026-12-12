import { preloadable } from "../lib/preload";

export const testerGate = preloadable(() => import("../components/app/TesterInviteGate"));
export const home = preloadable(() => import("../modules/home/components/HomeDashboard"));
export const daily = preloadable(() => import("../modules/features/DailyPullView"));
export const tarot = preloadable(() => import("../modules/tarot"));
export const astrology = preloadable(() => import("../modules/features/AstrologyView"));
export const ask = preloadable(() => import("../modules/ask"));
export const readings = preloadable(() => import("../modules/readings/ReadingsView"));
export const profile = preloadable(() => import("../modules/me"));

const destinations: Record<string, { warm: () => void }> = {
  "/app": home,
  "/app/daily": daily,
  "/app/tarot": tarot,
  "/app/astrology": astrology,
  "/app/ask": ask,
  "/app/readings": readings,
  "/app/profile": profile,
  "/app/profile/settings": profile,
};

export function preloadRoom(path: string) {
  const room = path.split(/[?#]/, 1)[0]!.replace(/\/+$/, "");
  if (room.startsWith("/app/readings/")) readings.warm();
  else if (room.startsWith("/app/tarot/")) tarot.warm();
  else destinations[room]?.warm();
}
