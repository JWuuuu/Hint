/** AbortSignal.any is not available in every supported WebView. */
export function combineRequestSignals(...sources: Array<AbortSignal | null | undefined>) {
  const signals = sources.filter((source): source is AbortSignal => Boolean(source));
  if (signals.length < 2) return { signal: signals[0], dispose: () => undefined };
  const controller = new AbortController();
  const listeners = signals.map(signal => {
    const abort = () => controller.abort(signal.reason);
    if (signal.aborted) abort(); else signal.addEventListener("abort", abort, { once: true });
    return () => signal.removeEventListener("abort", abort);
  });
  return { signal: controller.signal, dispose: () => { for (const remove of listeners) remove(); } };
}

/** One deadline covers enrollment, headers and the complete response body.
 * The race also settles callers when a transport/polyfill ignores abort.
 * Mutations are never retried here: a lost response can follow a server commit.
 */
export function createRequestLifetime(...sources: Array<AbortSignal | null | undefined>) {
  const deadline = new AbortController();
  const combined = combineRequestSignals(...sources, deadline.signal);
  const signal = combined.signal!;
  // Compatibility can make four sequential chart-provider calls. Keep this
  // backstop above ordinary provider latency; shorter endpoint signals win.
  const timer = setTimeout(() => deadline.abort(new DOMException("Request timed out. Please try again.", "TimeoutError")), 120_000);
  let rejectCancelled!: (reason: unknown) => void;
  const cancelled = new Promise<never>((_resolve, reject) => { rejectCancelled = reject; });
  const abort = () => rejectCancelled(signal.reason ?? new DOMException("Request cancelled", "AbortError"));
  // A caller may fail synchronous validation before its first asynchronous wait.
  void cancelled.catch(() => {});
  if (signal.aborted) abort(); else signal.addEventListener("abort", abort, { once: true });
  return {
    signal,
    waitFor: <T>(work: PromiseLike<T> | T): Promise<T> => Promise.race([Promise.resolve(work), cancelled]),
    dispose: () => { clearTimeout(timer); signal.removeEventListener("abort", abort); combined.dispose(); },
  };
}
