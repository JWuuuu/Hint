(() => {
  const key = window.hintSample || "run-return",
    version = "__VERSION__";
  const first = key.endsWith("-first"),
    shots = key.startsWith("shot-"),
    skip = key.startsWith("skip-");
  const now = () => performance.now(),
    run = (window.phaseTrace = {
      version,
      key,
      first,
      nav: performance.timeOrigin,
      html: now(),
      errors: [],
    });
  addEventListener("error", (e) => run.errors.push("" + e.message));
  addEventListener("unhandledrejection", (e) => run.errors.push("" + e.reason));
  const post = (x) => window.webkit.messageHandlers.meter.postMessage(x);
  const fetchAsset = window.fetch.bind(window);
  window.fetch = (u, ...args) =>
    /^(https?:|\/api\/)/.test(String(u?.url || u))
      ? Promise.reject(new TypeError("Offline"))
      : fetchAsset(u, ...args);
  if (first) {
    localStorage.clear();
    sessionStorage.clear();
  } else {
    localStorage.setItem("hint_launch_seen_v2", "1");
    localStorage.setItem("hint_guide_welcome_seen_v32", "1");
  }
  run.hadGreeting = localStorage.getItem("hint_guide_welcome_seen_v32") === "1";
  const check = (b) => {
    if (
      !b ||
      b.disabled ||
      b.closest("[inert]") ||
      document.querySelector(".hint-launch-intro")
    )
      return false;
    const { x, y, width, height } = b.getBoundingClientRect();
    return (
      width > 0 &&
      height > 0 &&
      b.contains(document.elementFromPoint(x + width / 2, y + height / 2))
    );
  };
  let bh = 0,
    sh = 0;
  function poll() {
    const b = document.querySelector("[data-testid=button-start-onboarding]"),
      s = document.querySelector(".hint-guide-welcome-header button");
    if (b && !run.mounted) run.mounted = now();
    const a = b?.closest(".hint-guide-welcome-actions");
    if (!run.skipReady && (sh = check(s) ? sh + 1 : 0) >= 2) {
      run.skipReady = now();
      if (skip) s.click();
    }
    if (shots && run.mounted && !run.earlyShot && now() - run.mounted > 950) {
      run.earlyShot = now();
      post({ version, shot: "greeting" });
    }
    if (
      skip &&
      document.querySelector(
        "[data-testid=input-tester-code],.hint-onboarding input",
      )
    )
      run.skipped = now();
    if (
      !skip &&
      !run.usable &&
      (bh =
        check(b) && (!a || +getComputedStyle(a).opacity >= 0.95)
          ? bh + 1
          : 0) >= 2
    ) {
      run.usable = now();
      if (shots) post({ version, shot: "begin" });
    }
    if (
      (run.usable && (!shots || run.earlyShot)) ||
      run.skipped ||
      now() > 13000
    ) {
      const nav = performance.getEntriesByType("navigation")[0];
      const entry = performance
        .getEntriesByType("resource")
        .find((r) => r.name.includes("__ENTRY__"));
      run.jsRequest = entry?.startTime;
      run.jsEnd = entry?.responseEnd;
      run.docEnd = nav?.responseEnd;
      run.button = b?.innerText;
      run.screen = document.body.innerText.slice(0, 140);
      if (skip && run.skipped) post({ version, shot: "skipped" });
      post(JSON.parse(JSON.stringify(run)));
      return;
    }
    requestAnimationFrame(poll);
  }
  requestAnimationFrame(poll);
})();
