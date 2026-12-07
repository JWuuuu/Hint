import { test as base, expect } from "@playwright/test";
import { quarantineReason } from "./quarantine";
export { expect };
export type { Page, Route, Locator, TestInfo } from "@playwright/test";

/** The deployed base path (GitHub Pages serves the app under /Hint); empty for root builds. */
const basePrefix = (process.env.HINT_E2E_BASE_PATH ?? "").replace(/\/$/, "");
/** An app path as the built app writes it into links: "/app" becomes "/Hint/app" under a base path. */
export const appHref = (path: string) => `${basePrefix}${path}`;

/** Every browser context is fictional; no test may reach a live API. */
export const test = base.extend<{ quarantine: void }>({
  // Reported as skipped (fixme) with its reason; see quarantine.ts.
  quarantine: [async ({}, use, testInfo) => {
    // HINT_E2E_RUN_QUARANTINED=1 runs quarantined tests anyway, to verify fixes before removing entries.
    const reason = process.env.HINT_E2E_RUN_QUARANTINED ? undefined : quarantineReason(testInfo.file, testInfo.title, testInfo.project.name);
    testInfo.fixme(Boolean(reason), reason);
    await use();
  }, { auto: true }],
  page: async ({ page }, use) => {
    if (basePrefix) {
      const goto = page.goto.bind(page);
      page.goto = (url, options) => goto(url.startsWith("/") && !url.startsWith(`${basePrefix}/`) ? `${basePrefix}${url}` : url, options);
    }
    await use(page);
  },
  context: async ({ context }, use) => {
    await context.route("**/api/**", route => route.fulfill({ status: 503, json: { error: "ISOLATED_TEST_UNMOCKED_API" } }));
    await context.addInitScript(() => {
      // Seed a fake persisted session for this test identity. Authentication itself
      // is covered with real middleware + isolated PostgreSQL in backend tests.
      const originalGet = Storage.prototype.getItem;
      const originalSet = Storage.prototype.setItem;
      Storage.prototype.getItem = function(key: string) {
        if (key.startsWith("hint_device_session_v1:") && originalGet.call(this, key) === null) {
          originalSet.call(this, key, JSON.stringify({ token: "isolated-fixture-token-000000000000000000000000000000", ownerId: "isolated-server-owner", expiresAt: "2099-01-01T00:00:00Z" }));
        }
        // Every fictional reader has already agreed to share with the reading and chart
        // services, so specs open the app itself. A spec about the permission page sets
        // "hint_e2e_ask_permission" first and is asked like a new person.
        if (key === "hint_service_consent_v1" && this === window.localStorage && originalGet.call(this, key) === null && originalGet.call(this, "hint_e2e_ask_permission") === null) {
          originalSet.call(this, key, JSON.stringify({ version: 1, granted: true, at: "2026-01-01T00:00:00.000Z" }));
        }
        return originalGet.call(this, key);
      };
    });
    await use(context);
  },
});
