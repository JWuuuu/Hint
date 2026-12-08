// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const apiFetch = vi.fn();
vi.mock("./api", () => ({ apiFetch: (...args: unknown[]) => apiFetch(...args), apiUrl: (path: string) => path }));
const { resumeInviteWithdrawal, withdrawServiceConsent } = await import("./serviceConsentSync");
const { serviceConsentGranted, setServiceConsent } = await import("./serviceConsent");

const PENDING = "hint_invite_withdrawal_v1";
beforeEach(() => { window.localStorage.clear(); apiFetch.mockReset(); });
afterEach(() => { window.localStorage.clear(); });

it("withdraws permission and closes the invitations sent before it", async () => {
  setServiceConsent(true);
  apiFetch.mockResolvedValue(new Response(JSON.stringify({ withdrawn: 1 }), { status: 200 }));
  await withdrawServiceConsent(new Date("2026-12-08T22:00:00Z"));
  expect(serviceConsentGranted()).toBe(false);
  expect(apiFetch).toHaveBeenCalledTimes(1);
  const [url, init] = apiFetch.mock.calls[0] as [string, RequestInit];
  expect(url).toMatch(/\/api\/compatibility\/invites\/withdraw$/);
  expect(init.method).toBe("POST");
  expect(JSON.parse(String(init.body))).toEqual({ before: "2026-12-08T22:00:00.000Z" });
  expect(window.localStorage.getItem(PENDING)).toBeNull();
});

it("keeps trying until the server has closed the invitations", async () => {
  setServiceConsent(true);
  apiFetch.mockRejectedValueOnce(new TypeError("offline"));
  await withdrawServiceConsent(new Date("2026-12-08T22:00:00Z"));
  expect(serviceConsentGranted()).toBe(false);
  expect(window.localStorage.getItem(PENDING)).toBe("2026-12-08T22:00:00.000Z");
  apiFetch.mockResolvedValueOnce(new Response("{}", { status: 503 }));
  await resumeInviteWithdrawal();
  expect(window.localStorage.getItem(PENDING)).toBe("2026-12-08T22:00:00.000Z");
  apiFetch.mockResolvedValueOnce(new Response(JSON.stringify({ withdrawn: 0 }), { status: 200 }));
  await resumeInviteWithdrawal();
  expect(window.localStorage.getItem(PENDING)).toBeNull();
  expect(JSON.parse(String((apiFetch.mock.calls[2] as [string, RequestInit])[1].body))).toEqual({ before: "2026-12-08T22:00:00.000Z" });
});

it("asks nothing of the server when no withdrawal is waiting", async () => {
  await resumeInviteWithdrawal();
  expect(apiFetch).not.toHaveBeenCalled();
});
