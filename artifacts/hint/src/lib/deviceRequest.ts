import { createRequestLifetime } from "@workspace/api-client-react";

// A WebView may ignore abort while receiving headers or reading the body.
// Keep both inside the deadline and apply any session changes only after it resolves.
export async function deviceRequest<T>(ms: number, read: (signal: AbortSignal) => Promise<T>, caller?: AbortSignal) {
  caller?.throwIfAborted();
  const deadline = new AbortController();
  const timer = setTimeout(() => deadline.abort(new DOMException("Request timed out", "TimeoutError")), ms);
  const lifetime = createRequestLifetime(caller, deadline.signal);
  try {
    return await lifetime.waitFor(read(lifetime.signal));
  } finally {
    clearTimeout(timer);
    lifetime.dispose();
  }
}
