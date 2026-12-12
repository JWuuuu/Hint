import { recordBetaEvent } from "../betaReport";
import { isNativeShell } from "./runtime";
import { parseHintUniversalLink, validatePublicUrl } from "../publicUrls";

export async function configureNativeDeepLinks(): Promise<() => Promise<void>> {
  if (!isNativeShell()) return async () => undefined;
  const { App } = await import("@capacitor/app");
  let active = true;
  let warmLinkReceived = false;
  function destinationFor(url: string) {
    const base = import.meta.env.VITE_HINT_PUBLIC_URL?.replace(/\/$/, "");
    // Receipt links return to Today. Only an exact public link can open it.
    if (base && url === (import.meta.env.VITE_HINT_DOWNLOAD_URL || base + "/download")) {
      try {
        if (validatePublicUrl(url).origin === validatePublicUrl(base).origin) return "/app";
      } catch { return null; }
    }
    return parseHintUniversalLink(url);
  }
  const navigate = ({ url }: { url: string }) => {
    const route = destinationFor(url);
    if (!active || !route) return;
    recordBetaEvent(route === "/app" ? "download_open" : "invite_open");
    const destination = `${import.meta.env.BASE_URL.replace(/\/$/, "")}${route}`;
    if (window.location.pathname === destination && !window.location.search && !window.location.hash) return;
    window.history.pushState(null, "", destination);
    window.dispatchEvent(new PopStateEvent("popstate"));
  };
  const listener = await App.addListener("appUrlOpen", event => {
    if (!active || !destinationFor(event.url)) return;
    warmLinkReceived = true;
    navigate(event);
  });
  try {
    const launch = await App.getLaunchUrl();
    if (launch && !warmLinkReceived) navigate(launch);
  } catch {
    // Warm links still work if only cold-launch lookup is unavailable.
  }
  return async () => { active = false; await listener.remove(); };
}
