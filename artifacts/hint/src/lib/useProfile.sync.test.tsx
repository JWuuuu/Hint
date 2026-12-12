// @vitest-environment jsdom
import { type PropsWithChildren } from "react";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { setAuthTokenGetter, setRequestIdentityGetter } from "@workspace/api-client-react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { clearBirthProfile, readBirthProfile, saveBirthProfile } from "./astro/userBirthProfile";
import { captureIdentityContext, getAnonId } from "./identity";
import { setServiceConsent } from "./serviceConsent";
import { syncPendingProfile, useProfile } from "./useProfile";

const input = {
  name: "Reader", birthDate: "2000-04-17", birthTime: "09:15", birthPlace: "Taipei",
  latitude: 25.03, longitude: 121.56, timezone: "Asia/Taipei", timezoneOffset: 8,
};
const remote = { ...input, anonId: "device-session-owner", createdAt: "2026-01-01T00:00:00Z" };
const startup = () => new Response("<html>Starting</html>", { headers: { "Content-Type": "text/html" } });
const fetcher = vi.fn<typeof fetch>();
let client: QueryClient;

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("hint_anon_id", getAnonId());
  setAuthTokenGetter(() => "fixture-token");
  setRequestIdentityGetter(captureIdentityContext);
  vi.stubGlobal("fetch", fetcher);
  client = new QueryClient({ defaultOptions: { queries: { gcTime: 0 }, mutations: { gcTime: 0 } } });
});
afterEach(() => {
  cleanup();
  client.clear();
  fetcher.mockReset();
  vi.unstubAllGlobals();
  setAuthTokenGetter(null);
  setRequestIdentityGetter(null);
  localStorage.clear();
});

function setup(localOnly = false) {
  const wrapper = ({ children }: PropsWithChildren) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return renderHook(() => useProfile({ localOnly }), { wrapper }).result;
}

async function emptyProfile() {
  fetcher.mockResolvedValueOnce(new Response(null, { status: 404 }));
  const result = setup();
  await waitFor(() => expect(result.current.isMissing).toBe(true));
  return result;
}

it.each<[string, () => Response]>([
  ["startup page", startup],
  ["invalid birth date", () => Response.json({ ...remote, birthDate: "2000-02-31" })],
  ["malformed place", () => Response.json({ ...remote, birthPlace: 123 })],
  ["missing device owner", () => Response.json({ ...remote, anonId: "" })],
])("does not import a %s as a profile", async (_, response) => {
  fetcher.mockResolvedValueOnce(response());
  const result = setup();
  await waitFor(() => expect(result.current.isMissing).toBe(true));
  expect(result.current.storageStatus).toBe("unsaved");
  expect(readBirthProfile()).toBeNull();
});

it("imports a valid authenticated profile under the local owner", async () => {
  fetcher.mockResolvedValueOnce(Response.json(remote));
  const result = setup();
  await waitFor(() => expect(result.current.profile).toMatchObject({ ...input, anonId: getAnonId() }));
  expect(readBirthProfile()).toMatchObject({ ...input, id: getAnonId() });
  expect(result.current.storageStatus).toBe("synced");
});

it.each<[string, () => Response]>([
  ["HTML", startup],
  ["server error", () => new Response(null, { status: 503 })],
  ["empty body", () => new Response(null, { status: 204 })],
  ["missing timestamp", () => Response.json({ ...remote, createdAt: undefined })],
  ["old name", () => Response.json({ ...remote, name: "Old reader" })],
  ["old date", () => Response.json({ ...remote, birthDate: "2000-04-18" })],
  ["old time", () => Response.json({ ...remote, birthTime: "11:11" })],
  ["old place", () => Response.json({ ...remote, birthPlace: "London" })],
  ["missing latitude", () => Response.json({ ...remote, latitude: null })],
  ["old longitude", () => Response.json({ ...remote, longitude: 0 })],
  ["missing timezone", () => Response.json({ ...remote, timezone: null })],
  ["old offset", () => Response.json({ ...remote, timezoneOffset: 0 })],
])("keeps the canonical local profile when the save returns %s", async (_, response) => {
  const result = await emptyProfile();
  fetcher.mockResolvedValueOnce(response());
  await act(async () => {
    const saved = await result.current.saveProfile(input);
    expect(saved).toMatchObject({ ...input, anonId: getAnonId() });
  });
  expect(result.current.storageStatus).toBe("local");
  expect(result.current.profile).toMatchObject(input);
  expect(readBirthProfile()).toMatchObject(input);
  expect(fetcher).toHaveBeenCalledTimes(2);
});

it("retries a failed save with the canonical fields and keeps the session owner out of local data", async () => {
  const result = await emptyProfile();
  fetcher.mockRejectedValueOnce(new TypeError("offline")).mockResolvedValueOnce(Response.json(remote));
  await act(async () => { await result.current.saveProfile(input); });
  expect(result.current.storageStatus).toBe("local");
  await act(async () => {
    const saved = await result.current.saveProfile({
      name: " Reader ", birthDate: input.birthDate, birthTime: input.birthTime, birthPlace: input.birthPlace,
    });
    expect(saved).toMatchObject({ ...input, anonId: getAnonId() });
  });
  const request = fetcher.mock.calls[2][1]!;
  expect(request.method).toBe("POST");
  expect(JSON.parse(String(request.body))).toEqual({ ...input, anonId: getAnonId() });
  expect(result.current.storageStatus).toBe("synced");
  expect(result.current.profile?.anonId).toBe(getAnonId());
  act(() => { saveBirthProfile({ ...input, birthTime: "12:00" }); });
  expect(result.current.storageStatus).toBe("local");
});

it("does not let a late initial load replace an edit made on the device", async () => {
  const pending = Promise.withResolvers<Response>();
  fetcher.mockReturnValueOnce(pending.promise);
  const result = setup();
  await waitFor(() => expect(fetcher).toHaveBeenCalledOnce());
  act(() => { saveBirthProfile({ ...input, name: "Newer" }); });
  await act(async () => { pending.resolve(Response.json(remote)); });
  await waitFor(() => expect(result.current.profile?.name).toBe("Newer"));
  expect(readBirthProfile()?.name).toBe("Newer");
  expect(result.current.storageStatus).toBe("local");
});

it("does not import a late profile after a local deletion", async () => {
  const pending = Promise.withResolvers<Response>();
  fetcher.mockReturnValueOnce(pending.promise);
  const result = setup();
  await waitFor(() => expect(fetcher).toHaveBeenCalledOnce());
  act(clearBirthProfile);
  await act(async () => { pending.resolve(Response.json(remote)); });
  await waitFor(() => expect(client.isFetching()).toBe(0));
  expect(result.current.profile).toBeNull();
  expect(readBirthProfile()).toBeNull();
  expect(result.current.storageStatus).toBe("unsaved");
});

it("returns the newer profile when an older save fails after it was confirmed", async () => {
  const result = await emptyProfile();
  const pending = Promise.withResolvers<Response>();
  fetcher.mockReturnValueOnce(pending.promise).mockResolvedValueOnce(Response.json(remote));
  let first!: Promise<unknown>;
  act(() => { first = result.current.saveProfile({ ...input, name: "Earlier" }); });
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
  await act(async () => { await result.current.saveProfile(input); });
  await act(async () => {
    pending.reject(new TypeError("offline"));
    await expect(first).resolves.toMatchObject(input);
  });
  expect(result.current.profile).toMatchObject(input);
  expect(result.current.storageStatus).toBe("synced");
});

it("ignores an earlier successful response after an identical retry fails", async () => {
  const result = await emptyProfile();
  const pending = Promise.withResolvers<Response>();
  fetcher.mockReturnValueOnce(pending.promise).mockResolvedValueOnce(startup());
  let first!: Promise<unknown>;
  act(() => { first = result.current.saveProfile(input); });
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
  await act(async () => { await result.current.saveProfile(input); });
  await act(async () => { pending.resolve(Response.json(remote)); await first; });
  expect(result.current.storageStatus).toBe("local");
  expect(result.current.profile).toMatchObject(input);
});

it("does not restore cleared details when a save completes", async () => {
  const result = await emptyProfile();
  const pending = Promise.withResolvers<Response>();
  fetcher.mockReturnValueOnce(pending.promise);
  let saved!: Promise<unknown>;
  act(() => { saved = result.current.saveProfile(input); });
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
  act(clearBirthProfile);
  await act(async () => {
    pending.resolve(Response.json(remote));
    await expect(saved).rejects.toMatchObject({ name: "AbortError" });
  });
  expect(result.current.storageStatus).toBe("unsaved");
  expect(result.current.profile).toBeNull();
  expect(readBirthProfile()).toBeNull();
});

it("keeps onboarding local until permission and retries only the pending revision", async () => {
  const result = setup(true);
  await act(async () => { await result.current.saveProfile(input); await syncPendingProfile(); });
  expect(fetcher).not.toHaveBeenCalled();
  expect(result.current.storageStatus).toBe("local");
  setServiceConsent(true);
  fetcher.mockResolvedValueOnce(startup()).mockResolvedValueOnce(Response.json(remote));
  await act(async () => { await syncPendingProfile(); });
  expect(result.current.storageStatus).toBe("local");
  await act(async () => { await Promise.all([syncPendingProfile(), syncPendingProfile()]); });
  expect(result.current.storageStatus).toBe("synced");
  await syncPendingProfile();
  expect(fetcher).toHaveBeenCalledTimes(2);
});

it("never uploads a deleted profile or an unreviewed replacement", async () => {
  const result = setup(true);
  await act(async () => { await result.current.saveProfile(input); });
  setServiceConsent(true);
  act(clearBirthProfile);
  await syncPendingProfile();
  expect(fetcher).not.toHaveBeenCalled();
  expect(result.current.storageStatus).toBe("unsaved");
});

it.each(["hint_birth_profile_v3:", "hint_profile_v2_", "hint_pending_profile_v1:"])("keeps onboarding open for retry when the phone ignores a write to %s", async prefix => {
  const result = setup(true);
  const write = Storage.prototype.setItem;
  const blocked = vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key, value) {
    if (!key.startsWith(prefix)) write.call(this, key, value);
  });
  try {
    await act(async () => { await expect(result.current.saveProfile(input)).rejects.toThrow(); });
    expect(fetcher).not.toHaveBeenCalled();
  } finally { blocked.mockRestore(); }
  await act(async () => { await result.current.saveProfile(input); });
  expect(readBirthProfile()).toMatchObject(input);
  expect(localStorage.getItem("hint_pending_profile_v1:" + getAnonId())).toBe(readBirthProfile()?.updatedAt);
});

it("keeps an interrupted profile edit across remount and retries it once with permission", async () => {
  setServiceConsent(true);
  const result = await emptyProfile();
  const pending = Promise.withResolvers<Response>();
  fetcher.mockReturnValueOnce(pending.promise);
  let edit!: Promise<unknown>;
  await act(async () => { edit = result.current.saveProfile(input); });
  const key = "hint_pending_profile_v1:" + getAnonId();
  expect(localStorage.getItem(key)).toBe(readBirthProfile()?.updatedAt);
  await syncPendingProfile();
  expect(fetcher).toHaveBeenCalledTimes(2);
  await act(async () => { pending.reject(new TypeError("offline")); await edit; });
  cleanup();
  client.clear();
  setServiceConsent(false);
  const reopened = setup(true);
  await waitFor(() => expect(reopened.current.profile).toMatchObject(input));
  await syncPendingProfile();
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(reopened.current.storageStatus).toBe("local");
  setServiceConsent(true);
  fetcher.mockResolvedValueOnce(Response.json(remote));
  await act(async () => { await Promise.all([syncPendingProfile(), syncPendingProfile()]); });
  expect(fetcher).toHaveBeenCalledTimes(3);
  expect(JSON.parse(String(fetcher.mock.calls[2][1]?.body))).toEqual({ ...input, anonId: getAnonId() });
  expect(localStorage.getItem(key)).toBeNull();
  expect(reopened.current.storageStatus).toBe("synced");
});

async function reopenOffline() {
  cleanup();
  client.clear();
  vi.resetModules();
  const { useProfile: useReopenedProfile } = await import("./useProfile");
  const wrapper = ({ children }: PropsWithChildren) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return renderHook(() => useReopenedProfile({ localOnly: true }), { wrapper }).result;
}

it("remembers a confirmed revision on cold start without another request or another copy of the profile", async () => {
  const result = await emptyProfile();
  fetcher.mockResolvedValueOnce(Response.json(remote));
  await act(async () => { await result.current.saveProfile(input); });
  expect(result.current.storageStatus).toBe("synced");
  const reopened = await reopenOffline();
  await waitFor(() => expect(reopened.current.profile).toMatchObject(input));
  expect(reopened.current.storageStatus).toBe("synced");
  expect(fetcher).toHaveBeenCalledTimes(2);
  const saved = localStorage.getItem("hint_synced_profile_v1:" + getAnonId());
  expect(JSON.parse(saved!)).toEqual({
    revision: readBirthProfile()?.updatedAt, api: (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/+$/, ""),
  });
  act(clearBirthProfile);
  expect(localStorage.getItem("hint_synced_profile_v1:" + getAnonId())).toBeNull();
  expect(reopened.current.storageStatus).toBe("unsaved");
});

it("does not carry a sync confirmation to an identical offline edit or a different server", async () => {
  const result = await emptyProfile();
  fetcher.mockResolvedValueOnce(Response.json(remote));
  await act(async () => { await result.current.saveProfile(input); });
  vi.stubEnv("VITE_API_BASE_URL", "https://other.invalid");
  try {
    const reopened = await reopenOffline();
    expect(reopened.current.storageStatus).toBe("local");
    await act(async () => { await reopened.current.saveProfile(input); });
  } finally { vi.unstubAllEnvs(); }
  const again = await reopenOffline();
  expect(again.current.storageStatus).toBe("local");
  expect(localStorage.getItem("hint_synced_profile_v1:" + getAnonId())).toBeNull();
  act(clearBirthProfile);
  expect(localStorage.getItem("hint_pending_profile_v1:" + getAnonId())).toBeNull();
});

it("never uploads an unreviewed replacement saved during the same millisecond", async () => {
  const result = setup(true);
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    await act(async () => { await result.current.saveProfile(input); });
    fetcher.mockResolvedValueOnce(Response.json(remote));
    act(() => { saveBirthProfile({ ...input, name: "Not queued" }); });
    setServiceConsent(true);
    await act(async () => { await syncPendingProfile(); });
    expect(fetcher).not.toHaveBeenCalled();
    expect(result.current.storageStatus).toBe("local");
  } finally { vi.useRealTimers(); }
});

it("does not retry a successful upload when the phone cannot save its confirmation", async () => {
  const result = await emptyProfile();
  setServiceConsent(true);
  fetcher.mockResolvedValueOnce(Response.json(remote));
  const write = Storage.prototype.setItem;
  const blocked = vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key, value) {
    if (key.startsWith("hint_synced_profile_v1:")) throw new Error("full");
    write.call(this, key, value);
  });
  try {
    await act(async () => { await result.current.saveProfile(input); await syncPendingProfile(); });
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(result.current.storageStatus).toBe("local");
    expect(readBirthProfile()).toMatchObject(input);
  } finally { blocked.mockRestore(); }
});

it("does not show one reader's confirmation for another reader with the same details", async () => {
  const result = await emptyProfile();
  fetcher.mockResolvedValueOnce(Response.json(remote));
  await act(async () => { await result.current.saveProfile(input); });
  const original = readBirthProfile();
  cleanup();
  localStorage.setItem("hint_anon_id", "other");
  localStorage.setItem("hint_birth_profile_v3:other", JSON.stringify({ ...original, id: "other" }));
  const reopened = await reopenOffline();
  expect(reopened.current.storageStatus).toBe("local");
  expect(fetcher).toHaveBeenCalledTimes(2);
});
