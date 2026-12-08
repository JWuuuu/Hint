// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { sendTarotChatMessage, setRequestGuard } from "@workspace/api-client-react";
import { apiFetch } from "./api";
import { ServiceConsentRequiredError, assertServiceRequestAllowed, sendsToServices, setServiceConsent } from "./serviceConsent";

const reply = () => new Response(JSON.stringify({ message: "A fictional reply.", source: "api" }), { status: 200, headers: { "content-type": "application/json" } });
let sent: ReturnType<typeof vi.fn>;
beforeEach(() => {
  window.localStorage.clear();
  sent = vi.fn(async () => reply());
  vi.stubGlobal("fetch", sent);
  setRequestGuard(assertServiceRequestAllowed);
});
afterEach(() => { setRequestGuard(null); vi.unstubAllGlobals(); vi.restoreAllMocks(); window.localStorage.clear(); });

it("does not send a reading question that was waiting when sharing was turned off", async () => {
  setServiceConsent(true);
  // A question queued while offline runs later, after the reader has withdrawn in Settings.
  setServiceConsent(false);
  await expect(sendTarotChatMessage({ message: "A fictional question?" } as never)).rejects.toBeInstanceOf(ServiceConsentRequiredError);
  expect(sent).not.toHaveBeenCalled();
  setServiceConsent(true);
  await sendTarotChatMessage({ message: "A fictional question?" } as never);
  expect(sent).toHaveBeenCalledTimes(1);
});

it("refuses a direct service request without permission before asking for a credential", async () => {
  await expect(apiFetch("/api/speech", { method: "POST", body: "{}" })).rejects.toBeInstanceOf(ServiceConsentRequiredError);
  expect(sent).not.toHaveBeenCalled();
});

it("knows which requests reach the reading and chart services", () => {
  const reaches: [string, string][] = [
    ["POST", "/api/tarot/reading"], ["POST", "/api/tarot/structured-reading"], ["POST", "/api/tarot/chat"], ["POST", "/api/tarot/spread-recommendation"],
    ["POST", "/api/hint/chat"], ["POST", "/api/speech"], ["POST", "/api/speech/transcription"], ["POST", "/api/transcribe"],
    ["POST", "/api/astro/natal"], ["POST", "/api/astro/synastry"], ["POST", "/api/astro/transits"], ["POST", "/api/astro/geo-details"], ["POST", "/api/astro/timezone"],
    ["POST", "/api/astrology/birth-chart"], ["POST", "/api/astrology/recalculate-chart"], ["POST", "/api/ai/astro-interpretation"],
    ["POST", "/api/compatibility/invite"], ["POST", "/api/compatibility/invite/a-token/complete"],
    ["POST", "https://api.mydailyhint.com/api/tarot/chat"], ["post", "/Hint/api/hint/chat/"],
  ];
  const stays: [string, string][] = [
    ["GET", "/api/astro/status"], ["GET", "/api/astrology/status"], ["GET", "/api/compatibility/invite/a-token"], ["GET", "/api/speech/transcription/status"],
    ["POST", "/api/profile"], ["DELETE", "/api/history"], ["POST", "/api/daily-receipts/get-or-create"], ["POST", "/api/daily-pull"],
    ["POST", "/api/compatibility/invites/withdraw"], ["POST", "/api/device-sessions"], ["GET", "/api/readings"], ["POST", "/api/history-notes"],
  ];
  for (const [method, url] of reaches) expect(sendsToServices(url, method), `${method} ${url}`).toBe(true);
  for (const [method, url] of stays) expect(sendsToServices(url, method), `${method} ${url}`).toBe(false);
});
