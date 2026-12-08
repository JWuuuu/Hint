// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const apiFetch = vi.fn();
let owner = "owner-a";
vi.mock("./api", () => ({ apiFetch: (...args: unknown[]) => apiFetch(...args), apiUrl: (path: string) => path }));
vi.mock("./identity", () => ({ captureIdentityContext: () => ({ owner, signal: new AbortController().signal, assertCurrent: () => {} }) }));
const { inviteWithdrawalPending, resumeInviteWithdrawal, startInviteWithdrawalRetries, withdrawServiceConsent } = await import("./serviceConsentSync");
const { serviceConsentGranted, setServiceConsent } = await import("./serviceConsent");

const waiting = (id: string) => window.localStorage.getItem(`hint_invite_withdrawal_v2:${id}`);
const ok = () => new Response(JSON.stringify({ withdrawn: 1 }), { status: 200 });
beforeEach(() => { window.localStorage.clear(); apiFetch.mockReset(); owner = "owner-a"; });
afterEach(() => { window.localStorage.clear(); });

it("withdraws permission and has the server close this profile's open invitations", async () => {
  setServiceConsent(true);
  apiFetch.mockResolvedValue(ok());
  expect(await withdrawServiceConsent()).toBe(true);
  expect(serviceConsentGranted()).toBe(false);
  const [url, init] = apiFetch.mock.calls[0] as [string, RequestInit];
  expect(url).toBe("/api/compatibility/invites/withdraw");
  expect(init.method).toBe("POST");
  // The server decides which invitations are older than the withdrawal: the device's clock is not asked.
  expect(JSON.parse(String(init.body))).toEqual({});
  expect(waiting("owner-a")).toBeNull();
  expect(inviteWithdrawalPending()).toBe(false);
});

it("says when the invitations could not be closed, and retries only for the profile that withdrew", async () => {
  setServiceConsent(true);
  apiFetch.mockRejectedValueOnce(new TypeError("offline"));
  expect(await withdrawServiceConsent()).toBe(false);
  expect(waiting("owner-a")).toBe("1");
  expect(inviteWithdrawalPending()).toBe(true);
  owner = "owner-b";
  expect(inviteWithdrawalPending()).toBe(false);
  await resumeInviteWithdrawal();
  expect(apiFetch).toHaveBeenCalledTimes(1);
  owner = "owner-a";
  apiFetch.mockResolvedValueOnce(new Response("{}", { status: 503 }));
  expect(await resumeInviteWithdrawal()).toBe(false);
  expect(waiting("owner-a")).toBe("1");
  apiFetch.mockResolvedValueOnce(ok());
  expect(await resumeInviteWithdrawal()).toBe(true);
  expect(waiting("owner-a")).toBeNull();
});

it("drops a waiting withdrawal once sharing is allowed again", async () => {
  window.localStorage.setItem("hint_invite_withdrawal_v2:owner-a", "1");
  setServiceConsent(true);
  expect(await resumeInviteWithdrawal()).toBeNull();
  expect(apiFetch).not.toHaveBeenCalled();
  expect(waiting("owner-a")).toBeNull();
});

it("asks nothing of the server when no withdrawal is waiting", async () => {
  expect(await resumeInviteWithdrawal()).toBeNull();
  expect(apiFetch).not.toHaveBeenCalled();
});

it("tries again when the device comes back online", async () => {
  window.localStorage.setItem("hint_invite_withdrawal_v2:owner-a", "1");
  apiFetch.mockResolvedValue(ok());
  const stop = startInviteWithdrawalRetries();
  window.dispatchEvent(new Event("online"));
  await vi.waitFor(() => expect(waiting("owner-a")).toBeNull());
  stop();
});
