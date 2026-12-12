import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getProfile,
  saveProfile as uploadProfile,
  useSaveProfile,
  getGetProfileQueryKey,
} from "@workspace/api-client-react";
import type { Profile, ProfileInput } from "@workspace/api-client-react";
import {
  readBirthProfile, saveBirthProfileFromAccountProfile, getBirthProfileConflict,
  pendingProfileKey, syncedProfileKey,
} from "./astro/userBirthProfile";
import { birthDetailsError, birthInputFingerprint, NAME_LIMIT, CITY_LIMIT } from "./birthDetails";
import { captureIdentityContext, getAnonId } from "./identity";
import { serviceConsentGranted, subscribeServiceConsent } from "./serviceConsent";
import type { BirthProfile } from "../types/astrology";

// The generated client can also return a startup page with HTTP 200.
// The server's authenticated device owner is distinct from the local owner.
function isRemoteProfile(value: unknown): value is Profile {
  if (!value || typeof value !== "object") return false;
  const row = value as Partial<Profile>;
  return typeof row.anonId === "string" && !!row.anonId.trim() &&
    typeof row.name === "string" && !!row.name.trim() &&
    typeof row.birthDate === "string" &&
    (row.birthTime == null || typeof row.birthTime === "string") &&
    (row.birthPlace == null || typeof row.birthPlace === "string") &&
    (row.timezone == null || typeof row.timezone === "string") &&
    typeof row.createdAt === "string" && Number.isFinite(Date.parse(row.createdAt)) &&
    (row.updatedAt === undefined || typeof row.updatedAt === "string" && Number.isFinite(Date.parse(row.updatedAt))) &&
    !birthDetailsError(row);
}

function canImportProfile(anonId: string) {
  return !getBirthProfileConflict() && !localStorage.getItem(`hint_birth_deleted_v1:${anonId}`);
}

function profileInput(birth: BirthProfile): Omit<ProfileInput, "anonId"> {
  return {
    name: birth.name, birthDate: birth.birthDate,
    birthTime: birth.birthTime || undefined, birthPlace: birth.birthPlace || undefined,
    latitude: birth.latitude ?? null, longitude: birth.longitude ?? null,
    timezone: birth.timezone ?? null, timezoneOffset: birth.timezoneOffset ?? null,
  };
}

type StorageStatus = "synced" | "local" | "unsaved";
// Keep the attempt identity in memory so identical retries cannot confirm each other.
const lastSave = new Map<string, { details: string }>();
function syncConfirmation(profile: BirthProfile) {
  const api = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/+$/, "");
  return JSON.stringify({ revision: profile.updatedAt, api });
}

function savedDetails(profile: Profile | BirthProfile): string {
  return `${profile.name}\u0000${birthInputFingerprint(profile)}`;
}

function storageStatusFor(anonId: string, current: BirthProfile | null): StorageStatus {
  if (!current) return "unsaved";
  try {
    if (current.id !== anonId || localStorage.getItem(pendingProfileKey(anonId)) !== null) return "local";
    return localStorage.getItem(syncedProfileKey(anonId)) === syncConfirmation(current) ? "synced" : "local";
  } catch { return "local"; }
}

function recordSave(anonId: string, current: BirthProfile, status: StorageStatus) {
  const attempt = { details: savedDetails(current) };
  if (status === "synced") {
    // Save only the confirmed local revision and destination. If storage is
    // full the UI stays conservative without scheduling a duplicate upload.
    try { localStorage.setItem(syncedProfileKey(anonId), syncConfirmation(current)); }
    catch { /* The local profile was already saved. */ }
  }
  lastSave.set(anonId, attempt);
  window.dispatchEvent(new Event("hint.profile.storageStatus"));
  return attempt;
}

const uploading = new Set<string>();
const editing = new Map<string, ReturnType<typeof recordSave>>();

function clearPending(key: string, revision: string) {
  if (localStorage.getItem(key) !== revision) return false;
  localStorage.removeItem(key);
  return localStorage.getItem(key) === null;
}

// Keep only the revision here. The canonical profile remains the sole source of birth data.
export async function syncPendingProfile() {
  const identity = captureIdentityContext();
  const key = pendingProfileKey(identity.owner);
  const revision = localStorage.getItem(key);
  if (!revision || !serviceConsentGranted() || uploading.has(key) || editing.has(key)) return;
  const profile = readBirthProfile();
  if (!profile || profile.updatedAt !== revision || !canImportProfile(identity.owner)) return;

  const attempt = recordSave(identity.owner, profile, "local");
  uploading.add(key);
  const permission = new AbortController();
  const unsubscribe = subscribeServiceConsent(() => {
    if (!serviceConsentGranted()) permission.abort();
  });
  try {
    const saved = await uploadProfile({ ...profileInput(profile), anonId: identity.owner }, { signal: permission.signal });
    permission.signal.throwIfAborted();
    identity.assertCurrent();
    const current = readBirthProfile();
    if (!current || current.updatedAt !== revision || localStorage.getItem(key) !== revision ||
        lastSave.get(identity.owner) !== attempt || savedDetails(current) !== attempt.details ||
        !isRemoteProfile(saved) || savedDetails(saved) !== attempt.details) return;
    if (clearPending(key, revision)) recordSave(identity.owner, current, "synced");
  } finally {
    unsubscribe();
    uploading.delete(key);
  }
}

export function useProfile({ localOnly = false } = {}) {
  const anonId = getAnonId();
  const [storageStatus, setStatus] = useState(() => storageStatusFor(anonId, readBirthProfile()));
  const queryClient = useQueryClient();
  const queryKey = localOnly ? ["onboarding-profile", anonId] : getGetProfileQueryKey({ anonId });

  const query = useQuery<Profile | null>({
    queryKey,
    queryFn: async ({ signal }) => {
      const identity = captureIdentityContext();
      if (identity.owner !== anonId) throw new DOMException("Local profile changed", "AbortError");
      const canonical = readBirthProfile();
      if (canonical) return { ...canonical, anonId };
      if (localOnly || !canImportProfile(anonId)) return null;
      try {
        const remote = await getProfile({ anonId }, { signal });
        identity.assertCurrent();
        signal.throwIfAborted();
        // An edit or deletion during the initial request takes precedence.
        const current = readBirthProfile();
        if (current) return { ...current, anonId };
        if (!isRemoteProfile(remote) || !canImportProfile(anonId)) return null;
        const saved = saveBirthProfileFromAccountProfile(remote);
        if (!saved) return null;
        recordSave(anonId, saved, savedDetails(saved) === savedDetails(remote) ? "synced" : "local");
        return { ...saved, anonId };
      } catch (error) {
        identity.assertCurrent();
        if ((error as { name?: string })?.name === "AbortError") throw error;
        const current = readBirthProfile();
        return current ? { ...current, anonId } : null;
      }
    },
    retry: false,
    staleTime: 5 * 60 * 1000,
  });

  const saveMutation = useSaveProfile({ mutation: { retry: false, networkMode: "always" } });
  const profile = query.data ?? null;
  const isMissing = query.isSuccess && query.data === null;

  useEffect(() => {
    const updateStatus = () => setStatus(storageStatusFor(anonId, readBirthProfile()));
    const sync = () => {
      const current = readBirthProfile();
      lastSave.delete(anonId);
      setStatus(storageStatusFor(anonId, current));
      queryClient.setQueryData(queryKey, current ? { ...current, anonId } : null);
    };
    window.addEventListener("hint.birthProfile.updated", sync);
    window.addEventListener("hint.profile.storageStatus", updateStatus);
    return () => {
      window.removeEventListener("hint.birthProfile.updated", sync);
      window.removeEventListener("hint.profile.storageStatus", updateStatus);
    };
  }, [anonId, queryClient]);

  async function saveProfile(input: Omit<ProfileInput, "anonId">) {
    const identity = captureIdentityContext();
    if (identity.owner !== anonId) throw new DOMException("Local profile changed", "AbortError");
    if (input.name.trim().length > NAME_LIMIT || (input.birthPlace?.trim().length ?? 0) > CITY_LIMIT) throw new Error("Profile details are too long");
    // Resolve inherited geo fields before writing the same values to the mirror and the API.
    const birth = saveBirthProfileFromAccountProfile(input);
    if (!birth) throw new Error("Invalid birth details");
    const data = { ...profileInput(birth), anonId };
    const local: Profile = {
      ...data, birthTime: data.birthTime ?? null, birthPlace: data.birthPlace ?? null,
      createdAt: birth.createdAt, updatedAt: birth.updatedAt,
    };
    try {
      const mirror = `hint_profile_v2_${anonId}`;
      const value = JSON.stringify(local);
      localStorage.setItem(mirror, value);
      if (localStorage.getItem(mirror) !== value) throw new Error();
    } catch {
      throw new Error("Profile could not be saved on this device");
    }
    queryClient.setQueryData(queryKey, local);
    const attempt = recordSave(anonId, birth, "local");
    // Keep the revision through a failed request or an interrupted app session.
    const key = pendingProfileKey(anonId);
    localStorage.setItem(key, birth.updatedAt);
    if (localStorage.getItem(key) !== birth.updatedAt) throw new Error("Profile could not be queued on this device");
    if (localOnly) return local;

    editing.set(key, attempt);
    let saved: Profile | undefined;
    try {
      saved = await saveMutation.mutateAsync({ data });
    } catch (error) {
      if ((error as { name?: string })?.name === "AbortError") throw error;
    } finally {
      if (editing.get(key) === attempt) editing.delete(key);
    }
    identity.assertCurrent();
    const current = readBirthProfile();
    if (!current) throw new DOMException("Local profile changed", "AbortError");
    if (lastSave.get(anonId) !== attempt || current.updatedAt !== birth.updatedAt || savedDetails(current) !== attempt.details) {
      return { ...current, anonId };
    }
    if (!isRemoteProfile(saved) || savedDetails(saved) !== attempt.details || !clearPending(key, birth.updatedAt)) return local;

    const confirmed = { ...local, createdAt: saved.createdAt, updatedAt: saved.updatedAt ?? birth.updatedAt };
    queryClient.setQueryData(queryKey, confirmed);
    recordSave(anonId, birth, "synced");
    return confirmed;
  }

  return {
    anonId,
    storageStatus,
    profile,
    isLoading: query.isLoading,
    isMissing,
    isError: query.isError,
    saveProfile,
    isSaving: saveMutation.isPending,
    refetch: query.refetch,
  };
}
