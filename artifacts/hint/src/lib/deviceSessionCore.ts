export type DeviceSession = { token: string; ownerId: string; expiresAt: string };
// "invite": the private beta needs a (valid) tester invite; "inviteFull": that invite is on its maximum devices.
export type DeviceSessionFailure = "unavailable" | "storage" | "expired" | "revoked" | "invite" | "inviteFull" | "rateLimited";
export class DeviceSessionError extends Error {
  constructor(public readonly reason: DeviceSessionFailure) { super(`Device connection: ${reason}`); }
}

type Dependencies = {
  read: () => Promise<string | null>;
  write: (value: string) => Promise<void>;
  prepareEnrollment?: (signal?: AbortSignal) => Promise<void>;
  enroll: () => Promise<DeviceSession>;
  wasRevoked?: () => boolean;
  onFailure?: (reason: DeviceSessionFailure | null) => void;
  now?: () => number;
  withLock?: <T>(work: () => Promise<T>) => Promise<T>;
};

export function parseSession(value: unknown): DeviceSession {
  const session = value as Partial<DeviceSession> | null;
  if (!session || typeof session.token !== "string" || session.token.length < 32 ||
      typeof session.ownerId !== "string" || !session.ownerId ||
      typeof session.expiresAt !== "string" || !Number.isFinite(Date.parse(session.expiresAt))) {
    throw new DeviceSessionError("storage");
  }
  return session as DeviceSession;
}

/** Never authorizes an old anonymous ID or replaces an expired/revoked owner. */
export function createDeviceSessionManager(deps: Dependencies) {
  let session: DeviceSession | null = null;
  let persisted = false;
  let pending: Promise<string> | null = null;
  let revoked = false;
  async function load(allowEnrollment: boolean, signal?: AbortSignal): Promise<string | null> {
    try {
      if (revoked || deps.wasRevoked?.()) throw new DeviceSessionError("revoked");
      let stored: string | null;
      try { stored = await deps.read(); } catch (error) {
        if ((error as { name?: string })?.name === "AbortError") throw error;
        throw new DeviceSessionError("storage");
      }
      if (revoked || deps.wasRevoked?.()) throw new DeviceSessionError("revoked");
      if (stored !== null) {
        let durable: DeviceSession;
        try { durable = parseSession(JSON.parse(stored)); } catch { throw new DeviceSessionError("storage"); }
        if (session && (session.token !== durable.token || session.ownerId !== durable.ownerId)) throw new DeviceSessionError("storage");
        session = durable; persisted = true;
      } else if (persisted) {
        throw new DeviceSessionError("storage");
      } else if (!session) {
        if (!allowEnrollment) return null;
        // Once the invite is submitted the server may already have spent a
        // slot. Finish storing the response even if the reader leaves.
        signal?.throwIfAborted();
        try { session = parseSession(await deps.enroll()); }
        catch (error) { throw error instanceof DeviceSessionError ? error : new DeviceSessionError("unavailable"); }
      }
      if (Date.parse(session.expiresAt) <= (deps.now?.() ?? Date.now())) throw new DeviceSessionError("expired");
      if (!persisted) {
        // Retain a newly issued token in memory for a storage retry, but do not
        // send personal data until the credential itself is durably saved.
        try { await deps.write(JSON.stringify(session)); persisted = true; }
        catch { throw new DeviceSessionError("storage"); }
      }
      deps.onFailure?.(null);
      return session.token;
    } catch (error) {
      if ((error as { name?: string })?.name === "AbortError") throw error;
      const failure = error instanceof DeviceSessionError ? error : new DeviceSessionError("unavailable");
      deps.onFailure?.(failure.reason);
      throw failure;
    }
  }
  async function connect(signal?: AbortSignal): Promise<string> {
    const locked = (allowEnrollment: boolean) => deps.withLock
      ? deps.withLock(() => load(allowEnrollment, signal))
      : load(allowEnrollment, signal);
    if (deps.prepareEnrollment) {
      const existing = await locked(false);
      if (existing) return existing;
      // Keep the identity lock available during a cold start. Another tab might
      // finish enrollment in the meantime, so read the credential again below.
      try { signal?.throwIfAborted(); await deps.prepareEnrollment(signal); }
      catch (error) {
        if ((error as { name?: string })?.name === "AbortError") throw error;
        const failure = error instanceof DeviceSessionError ? error : new DeviceSessionError("unavailable");
        deps.onFailure?.(failure.reason);
        throw failure;
      }
    }
    return (await locked(true))!;
  }
  function handleLockFailure(error: unknown): never {
    if (error instanceof DeviceSessionError || (error as { name?: string })?.name === "AbortError") throw error;
    const failure = new DeviceSessionError("storage");
    deps.onFailure?.(failure.reason);
    throw failure;
  }
  return {
    // Opening a room may restore a credential, but only Connect can spend an invite.
    async restoreToken() {
      if (pending) return pending;
      try {
        return await (deps.withLock ? deps.withLock(() => load(false)) : load(false));
      } catch (error) {
        return handleLockFailure(error);
      }
    },
    getToken(signal?: AbortSignal): Promise<string> {
      if (!pending) pending = connect(signal).catch(handleLockFailure).finally(() => { pending = null; });
      return pending;
    },
    invalidate(token: string) {
      if (session?.token !== token) return false;
      revoked = true; deps.onFailure?.("revoked");
      return true;
    },
  };
}
