import { recordBetaEvent } from "../betaReport";
import { isNativeShell } from "./runtime";
import { parseHintUniversalLink } from "../publicUrls";
import { downloadAddress, parseResultLink, receiveResult } from "../../modules/screenshot/resultLink";

export async function configureNativeDeepLinks(): Promise<() => Promise<void>> {
  if (!isNativeShell()) return async () => undefined;
  const { App } = await import("@capacitor/app");
  let active = true;
  let warmLinkReceived = false;
  function destinationFor(url: string) {
    if (url === downloadAddress()) return "/app";
    return parseResultLink(url) ?? parseHintUniversalLink(url);
  }
  const navigate = (route: ReturnType<typeof destinationFor>) => {
    if (!active || !route) return;
    if (typeof route !== "string") {
      receiveResult(route);
      return;
    }
    receiveResult(null);
    recordBetaEvent(route === "/app" ? "download_open" : "invite_open");
    const destination = `${import.meta.env.BASE_URL.replace(/\/$/, "")}${route}`;
    if (window.location.pathname === destination && !window.location.search && !window.location.hash) return;
    window.history.pushState(null, "", destination);
    window.dispatchEvent(new PopStateEvent("popstate"));
  };
  const listener = await App.addListener("appUrlOpen", event => {
    const destination = destinationFor(event.url);
    if (!active || !destination) return;
    warmLinkReceived = true;
    navigate(destination);
  });
  try {
    const launch = await App.getLaunchUrl();
    if (launch && !warmLinkReceived) navigate(destinationFor(launch.url));
  } catch {
    // Warm links still work if only cold-launch lookup is unavailable.
  }
  return async () => { active = false; await listener.remove(); };
}
