import { apiPreflight, createRequestLifetime, setAuthFailureHandler, setAuthTokenGetter, setBaseUrl, setRequestGuard, setRequestFailureHandler, setRequestIdentityGetter } from "@workspace/api-client-react";
import { hasFailureReport, recordRequestFailure } from "./mobile/failureReport";
import { isNativeShell } from "./mobile";
import { getDeviceSessionToken, invalidateDeviceSession } from "./deviceSession";
import { captureIdentityContext, startIdentityCoordination } from "./identity";
import { assertServiceRequestAllowed } from "./serviceConsent";

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL?.replace(/\/+$/, "") ?? "";

export function configureApiClient() {
  setBaseUrl(apiBaseUrl || null);
  setAuthTokenGetter(() => getDeviceSessionToken("restore"));
  setAuthFailureHandler(invalidateDeviceSession);
  setRequestIdentityGetter(captureIdentityContext);
  setRequestGuard(assertServiceRequestAllowed);
  setRequestFailureHandler(hasFailureReport() ? recordRequestFailure : null);
  startIdentityCoordination();

  if (isNativeShell() && !apiBaseUrl) {
    console.warn(
      "Hint native build is missing VITE_API_BASE_URL. API-backed features need a deployed API URL in mobile builds.",
    );
  }
}

export function apiUrl(path: `/${string}`) {
  return `${apiBaseUrl}${path}`;
}

/** Only the configured API can receive this installation's credential. */
export async function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const expected = new URL(apiBaseUrl || "/", window.location.href);
  const target = new URL(input, window.location.href);
  const prefix = `${expected.pathname.replace(/\/$/, "")}/api/`;
  if (target.origin !== expected.origin || target.protocol !== expected.protocol || target.host !== expected.host ||
      target.username || target.password || !target.pathname.startsWith(prefix)) throw new Error("Invalid API destination");
  init.signal?.throwIfAborted();
  assertServiceRequestAllowed(target.href, init.method ?? "GET");
  const identity = captureIdentityContext();
  const { signal, dispose, waitFor } = createRequestLifetime(init.signal, identity.signal);
  let sent = false;
  try {
    signal.throwIfAborted(); identity.assertCurrent();
    const token = await waitFor(getDeviceSessionToken("restore"));
    signal?.throwIfAborted(); identity.assertCurrent();
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${token}`);
    // Again at the last moment: sharing may have been withdrawn while the credential was fetched.
    assertServiceRequestAllowed(target.href, init.method ?? "GET");
    const check = apiPreflight(input, init.method ?? "GET", init.body, signal);
    if (check) {
      input = await waitFor(check);
      signal.throwIfAborted(); identity.assertCurrent();
      assertServiceRequestAllowed(input, init.method ?? "GET");
    }
    sent = true;
    const response = await waitFor(fetch(input, { ...init, signal, headers, credentials: "omit", redirect: "error" }));
    signal?.throwIfAborted(); identity.assertCurrent();
    // Current direct API callers consume complete JSON or audio bodies. Finish
    // that body under the owner fence so a late body cannot populate new state.
    // WebKit can expose an empty stream for a bodyless network response. The
    // Response constructor still requires null for these HTTP statuses.
    const bodyless = init.method?.toUpperCase() === "HEAD" || [204, 205, 304].includes(response.status);
    const body = bodyless || response.body === null ? null : await waitFor(response.arrayBuffer());
    signal?.throwIfAborted(); identity.assertCurrent();
    if (response.status === 401) {
      let confirmed = false;
      try { confirmed = !!body && JSON.parse(new TextDecoder().decode(body))?.code === "DEVICE_SESSION_INVALID"; }
      catch { /* A proxy response must not permanently disconnect the phone. */ }
      if (confirmed) invalidateDeviceSession(token, true);
      else invalidateDeviceSession(token);
    }
    const result = new Response(body, { status: response.status, statusText: response.statusText, headers: response.headers });
    if (response.status >= 400) recordRequestFailure(response.status);
    return result;
  } catch (error) {
    if (sent && (!signal.aborted || signal.reason?.name === "TimeoutError")) {
      recordRequestFailure(signal.aborted ? "timeout" : "network");
    }
    throw error;
  } finally { dispose(); }
}
