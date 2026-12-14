// @vitest-environment jsdom
import { stubCurrentApi } from "../test/currentApi";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { sendTarotChatMessage, setAuthTokenGetter, setRequestGuard } from "@workspace/api-client-react";

// The credential arrives when the test says so, to withdraw while a request waits for it.
let releaseToken: (token: string) => void = () => {};
const token = vi.fn(() => new Promise<string>(resolve => { releaseToken = resolve; }));
vi.mock("./deviceSession", () => ({ getDeviceSessionToken: () => token(), invalidateDeviceSession: () => {} }));
const { apiFetch } = await import("./api");
import { ServiceConsentRequiredError, assertServiceRequestAllowed, sendsToServices, setServiceConsent } from "./serviceConsent";

const reply = () => new Response(JSON.stringify({ message: "A fictional reply.", source: "api" }), { status: 200, headers: { "content-type": "application/json" } });
let sent: ReturnType<typeof vi.fn>;
beforeEach(() => {
  window.localStorage.clear();
  sent = vi.fn(async () => reply());
  stubCurrentApi(sent);
  setRequestGuard(assertServiceRequestAllowed);
});
afterEach(() => { setRequestGuard(null); setAuthTokenGetter(null); token.mockClear(); vi.unstubAllGlobals(); vi.restoreAllMocks(); window.localStorage.clear(); });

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
  expect(token).not.toHaveBeenCalled();
  expect(sent).not.toHaveBeenCalled();
});

it("does not send a direct request when sharing is withdrawn while it waits for its credential", async () => {
  setServiceConsent(true);
  const request = apiFetch("/api/speech", { method: "POST", body: "{}" });
  await vi.waitFor(() => expect(token).toHaveBeenCalled());
  setServiceConsent(false);
  releaseToken("a-fictional-credential");
  await expect(request).rejects.toBeInstanceOf(ServiceConsentRequiredError);
  expect(sent).not.toHaveBeenCalled();
});

it("does not send a reading question when sharing is withdrawn while it waits for its credential", async () => {
  setServiceConsent(true);
  setAuthTokenGetter(() => token());
  const request = sendTarotChatMessage({ message: "A fictional question?" } as never);
  await vi.waitFor(() => expect(token).toHaveBeenCalled());
  setServiceConsent(false);
  releaseToken("a-fictional-credential");
  await expect(request).rejects.toBeInstanceOf(ServiceConsentRequiredError);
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

it("checks a withdrawal in another tab even if this tab could only remember agreement in memory", async () => {
  const write = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw Error("full"); });
  setServiceConsent(true);
  write.mockRestore();
  setAuthTokenGetter(() => token());
  const request = sendTarotChatMessage({ message: "A fictional question?" } as never);
  await vi.waitFor(() => expect(token).toHaveBeenCalled());
  localStorage.setItem("hint_service_consent_v1", JSON.stringify({ version: 1, granted: false, at: new Date().toISOString() }));
  releaseToken("fixture");
  await expect(request).rejects.toBeInstanceOf(ServiceConsentRequiredError);
  expect(sent).not.toHaveBeenCalled();
});
