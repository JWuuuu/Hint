import { defineConfig } from "@playwright/test";
import production from "./playwright.production.config";

/**
 * Real touch-gesture checks, against the same production preview as the WebKit run.
 *
 * A moving touch sequence can only be injected through Chromium's DevTools protocol
 * (Input.dispatchTouchEvent), which drives the browser's own input pipeline. Playwright's
 * WebKit build offers touchscreen.tap alone: it has no CDP session, no touch-move
 * injection, and no wheel input in mobile emulation. A swipe there could only be
 * imitated by setting scrollLeft in script, which would not be gesture evidence.
 *
 * So swipe gestures run here in Chromium, and the WebKit phone projects keep the
 * tap, keyboard and accessibility coverage of the same controls. Neither proves
 * native iOS Safari momentum scrolling; that remains a physical-device check.
 *
 *   pnpm run build:web && pnpm --filter @workspace/hint run test:e2e:gesture
 * Set HINT_CHROMIUM_PATH to use an already-installed Chromium.
 */
export default defineConfig({
  ...production,
  testDir: "./e2e-gesture",
  outputDir: "./test-results/gesture",
  reporter: [["list"], ["json", { outputFile: "./test-results/gesture-results.json" }]],
  use: {
    ...production.use,
    browserName: "chromium",
    launchOptions: process.env.HINT_CHROMIUM_PATH ? { executablePath: process.env.HINT_CHROMIUM_PATH } : {},
  },
  projects: [
    { name: "chromium-touch-iphone-se", use: { viewport: { width: 375, height: 667 } } },
  ],
});
