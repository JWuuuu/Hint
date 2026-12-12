/** Preloading evaluates code only. A failed warm-up must not poison a later tap. */
export function preloadable<T>(importModule: () => Promise<T>) {
  let ready: T | undefined;
  let pending: Promise<T> | undefined;
  function load() {
    return pending ??= importModule().then(module => {
      ready = module;
      return module;
    }).catch(error => {
      pending = undefined;
      throw error;
    });
  }
  return {
    load,
    current: () => ready,
    warm: () => { void load().catch(() => { /* A real visit handles the error. */ }); },
  };
}

// The first frame may still be the one that mounted the screen. Give it a
// paint before asking for idle time. WebKit without idle callbacks uses a timer.
export function afterPaint(work: () => void) {
  let frame = 0, timer = 0, idle = 0;
  function schedule() {
    const run = () => { if (document.visibilityState !== "hidden") work(); };
    if (typeof window.requestIdleCallback === "function" && typeof window.cancelIdleCallback === "function") {
      idle = window.requestIdleCallback(run, { timeout: 1200 });
    } else {
      timer = window.setTimeout(run, 180);
    }
  }
  if (typeof window.requestAnimationFrame === "function") {
    frame = window.requestAnimationFrame(() => { frame = window.requestAnimationFrame(schedule); });
  } else {
    schedule();
  }
  return () => {
    if (frame) window.cancelAnimationFrame(frame);
    if (idle) window.cancelIdleCallback(idle);
    if (timer) window.clearTimeout(timer);
  };
}
