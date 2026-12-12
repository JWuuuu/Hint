// Reports stay on the phone until the tester explicitly copies one. Only fixed
// event names and day buckets are kept. Never accept payloads from errors or the store.
const events = [
  "price_view", "price_yes", "price_no", "price_unsure", "receipt_read", "invite_open", "invite_read",
  "active", "download_open", "daily_open", "tarot_reveal", "offer_view", "buy_tap",
  "test_purchase", "pending", "cancelled", "restored", "restore_empty", "access_removed",
  "store_error", "app_error", "promise_error", "slow_start", "service_error", "connected",
] as const;
type EventName = typeof events[number];
type Day = Partial<Record<EventName, number>>;
type Report = { version: 1; sample: string; build: string; days: Record<string, Day> };
const dayKey = (ms = Date.now()) => new Date(ms).toISOString().slice(0, 10);
const maxDays = 35;

export function betaReportEnabled() {
  return import.meta.env.MODE === "development" || import.meta.env.VITE_HINT_BETA_REPORT === "1";
}

function key() {
  const owner = localStorage.getItem("hint_anon_id");
  return owner ? "hint_beta_report_v1:" + owner : null;
}

function build() {
  const src = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.getAttribute("src");
  return src?.match(/\/assets\/index-([A-Za-z0-9_-]{6,16})\.js$/)?.[1] ?? "development";
}

export function readBetaReport(): Report | null {
  if (!betaReportEnabled()) return null;
  try {
    const name = key();
    const data = name && JSON.parse(localStorage.getItem(name) ?? "null");
    if (data?.version !== 1 || typeof data.sample !== "string" || !/^[a-f0-9]{32}$/.test(data.sample) || data.build !== build()) return null;
    const days: Report["days"] = {};
    const earliest = dayKey(Date.now() - (maxDays - 1) * 86400000);
    for (const date of Object.keys(data.days).sort().slice(-maxDays)) {
      if (date < earliest || date > dayKey() || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
      const day: Day = {};
      for (const event of events) {
        const count = data.days[date]?.[event];
        if (Number.isInteger(count) && count > 0 && count <= 999) day[event] = count;
      }
      days[date] = day;
    }
    return { version: 1, sample: data.sample, build: build(), days };
  } catch { return null; }
}

export function setBetaReport(enabled: boolean) {
  try {
    const name = key();
    if (!name || !betaReportEnabled()) return false;
    if (!enabled) {
      localStorage.removeItem(name);
      return localStorage.getItem(name) === null;
    }
    if (!readBetaReport()) {
      const sample = crypto.randomUUID().replaceAll("-", "");
      const report: Report = { version: 1, sample, build: build(), days: { [dayKey()]: { active: 1 } } };
      localStorage.setItem(name, JSON.stringify(report));
    }
    return Boolean(readBetaReport());
  } catch { return false; }
}

export function recordBetaEvent(event: EventName) {
  try {
    const name = key();
    if (!name || !events.includes(event)) return;
    const saved = localStorage.getItem(name);
    if (!saved) return;
    const report = readBetaReport();
    if (!report) return;
    const day = report.days[dayKey()] ??= {};
    day.active = 1;
    // Keep the order of same-day actions without storing links or timestamps.
    if (event === "daily_open" || event === "tarot_reveal") {
      if (day.download_open) day.receipt_read = 1;
      if (day.invite_open) day.invite_read = 1;
    }
    if (event !== "active") day[event] = Math.min(999, (day[event] ?? 0) + 1);
    if (name === key() && saved === localStorage.getItem(name)) localStorage.setItem(name, JSON.stringify(report));
  } catch { /* A full phone must never interrupt a reading. */ }
}

let started = false;
export function startBetaReport() {
  if (!betaReportEnabled() || started) return;
  started = true;
  recordBetaEvent("active");
  window.addEventListener("error", () => recordBetaEvent("app_error"));
  window.addEventListener("unhandledrejection", () => recordBetaEvent("promise_error"));
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) recordBetaEvent("active");
  });
}
