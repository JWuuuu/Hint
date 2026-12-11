// Preparing a receipt takes a few steps that each hold the page still for around a tenth of a second:
// encoding a card picture, decoding a sheet, encoding the saved image. Run back to back they freeze the
// page for several frames in a row. Here they take turns, and each one starts only after the page has
// drawn a frame on time, so two of them never land in neighbouring frames.

/** Frames this close together mean the page is keeping up (20 frames a second or better). */
const ON_TIME_MS = 50;
/** Never hold a receipt back longer than this for a page that is not keeping up. */
const LONGEST_WAIT_MS = 500;

let line: Promise<unknown> = Promise.resolve();
let queued = 0;
/** False once a wait has run out: a page that cannot draw on time gains nothing from more waiting. */
let pacing = true;

function frameOnTime(): Promise<void> {
  // A hidden page draws no frames, and has nothing on screen to keep smooth.
  if (typeof requestAnimationFrame !== "function" || document.visibilityState !== "visible") return Promise.resolve();
  return new Promise(resolve => {
    let previous: number | undefined, onTime = 0, settled = false;
    const finish = (caughtUp: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      pacing = caughtUp;
      resolve();
    };
    const timer = setTimeout(() => finish(false), LONGEST_WAIT_MS);
    const frame = (now: number) => {
      if (settled) return;
      if (previous !== undefined) onTime = now - previous < ON_TIME_MS ? onTime + 1 : 0;
      // One on-time frame can be a lucky gap between two long ones; two in a row means the page has caught up.
      if (onTime >= 2) { finish(true); return; }
      previous = now;
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
}

/**
 * Runs one heavy step of receipt preparation after the steps asked for earlier have finished and the page has
 * drawn a frame on time. Resolves or rejects with the step's own result. A step whose `signal` is already
 * cancelled when its turn comes is dropped without running.
 */
export function inReceiptWorkLine<T>(step: () => T | Promise<T>, signal?: AbortSignal): Promise<T> {
  queued++;
  const run = line.then(() => (signal?.aborted || !pacing ? undefined : frameOnTime())).then(() => {
    if (signal?.aborted) throw new DOMException("Receipt cancelled", "AbortError");
    return step();
  });
  const leave = () => { if (--queued === 0) pacing = true; };
  line = run.then(leave, leave);
  return run;
}

/** A font used elsewhere on the page can hold document.fonts.ready open. Both images
 * can use their fallback fonts if the page still has not settled after two seconds. */
export function waitForReceiptFonts(signal: AbortSignal): Promise<void> {
  const ready = document.fonts?.ready;
  if (!ready || signal.aborted) return Promise.resolve();
  return new Promise(resolve => {
    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", finish);
      resolve();
    };
    const timer = setTimeout(finish, 2_000);
    signal.addEventListener("abort", finish, { once: true });
    void ready.then(finish, finish);
  });
}
