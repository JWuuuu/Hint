// Injected only in the temporary Simulator copy, before the bundled entry.
(() => {
  const theme = window.exploreTheme;
  const query = (selector) => document.querySelector(selector);
  const byId = (id) => '[data-testid="' + id + '"]';
  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const report = (stage, point) => window.webkit.messageHandlers.explore.postMessage({ stage, ...point });
  let unexpectedRequest = false;
  const load = window.fetch.bind(window);
  window.fetch = (input, ...args) => {
    const url = new URL(input?.url || input, location.href);
    if (/^https?:/.test(url.protocol) || url.pathname.startsWith("/api/")) {
      if (url.pathname !== "/api/readyz") unexpectedRequest = true;
      return Promise.resolve(new Response("{}", { status: 503 }));
    }
    return load(input, ...args);
  };
  if (theme !== "light" && theme !== "dark") return;

  localStorage.clear();
  sessionStorage.clear();
  localStorage.setItem("hint-theme", theme === "light" ? "bright" : "dark");
  localStorage.setItem("hint-language", "en");

  const taps = [];
  addEventListener("click", (event) => {
    taps.push({ button: event.target.closest("a,button"), trusted: event.isTrusted });
  }, true);

  function check(condition, message) {
    if (!condition) throw new Error(message);
  }

  async function until(read, message) {
    const limit = performance.now() + 15000;
    while (performance.now() < limit) {
      const value = read();
      if (value) return value;
      await pause(70);
    }
    throw new Error(message);
  }

  // A mounted button may still be behind the opening animation. Wait for a
  // stationary visible target before handing its center to XCUICoordinate.tap().
  async function tap(selector, stage) {
    await until(() => query(selector), "Missing " + stage);
    let button;
    await document.fonts.ready;
    let previous;
    let stable = 0;
    const point = await until(() => {
      button = query(selector);
      if (!button || document.querySelector(".hint-launch-intro")) {
        stable = 0;
        return false;
      }
      const box = button.getBoundingClientRect();
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      const same = previous && ["x", "y", "width", "height"].every((key) => previous[key] === box[key]);
      previous = box;
      let visible = !button.disabled && !button.closest("[inert]") && box.width >= 44 && box.height >= 44;
      for (let node = button; node && visible; node = node.parentElement) {
        visible = Number(getComputedStyle(node).opacity) >= 0.95;
      }
      stable = same && visible && button.contains(document.elementFromPoint(x, y)) ? stable + 1 : 0;
      return stable >= 2 && { x, y };
    }, "Blocked " + stage);
    report(stage, point);
    const event = await until(() => taps.shift(), "Missing tap on " + stage);
    check(event.trusted && event.button === button, "Wrong tap on " + stage);
  }

  async function walk() {
    await tap(byId("button-start-onboarding"), "welcome");
    const invite = await until(() => query(byId("input-tester-code")), "Missing invitation");
    check(invite.value === "", "Code prefilled");
    await tap(byId("button-tester-later"), "invite");
    await until(() => query(byId("service-consent")), "Missing consent");
    check(!query(byId("tester-invite")) && !query(byId("onboarding-name")), "Gate remained");
    check(localStorage.getItem("hint_onboarding_complete_v3") === "1", "Onboarding pending");
    check(!localStorage.getItem("hint_service_consent_v1"), "Consent recorded early");
    await tap(byId("button-consent-agree"), "consent");
    await until(() => query(".hint-home-page") && location.pathname === "/app", "Missing Today");
    check(localStorage.getItem("hint_service_consent_v1"), "Consent missing");
    await tap('nav[data-app-tabbar] a[href="/app/daily"]', "today");
    await until(() => query(".hint-daily-page") && location.pathname === "/app/daily", "Missing Daily");
    check(document.documentElement.dataset.hintTheme === (theme === "light" ? "bright" : "dark"), "Wrong theme");
    await until(() => document.body.innerText.includes("Daily Sky Card"), "Missing Daily heading");
    check(!unexpectedRequest, "Unexpected API request");
    report("done");
  }

  addEventListener("load", () => walk().catch((error) => report("error|" + error.message)));
})();
