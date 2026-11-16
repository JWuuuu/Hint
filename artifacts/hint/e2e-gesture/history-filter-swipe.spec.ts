import { test, expect, type Page } from '../e2e/fixtures';

/**
 * Real touch swipes on the History filter row. Chromium only: the touch sequence is
 * injected through the DevTools protocol, which Playwright's WebKit does not have
 * (see playwright.gesture.config.ts). Tap, keyboard and axe coverage of the same
 * controls runs in WebKit from e2e/history-filter-recovery.spec.ts.
 */
const owner = 'h18-fictional-history';
const fixedTime = '2026-11-10T12:00:00Z';

// Same isolated, fictional History page as e2e/history-filter-recovery.spec.ts.
test.beforeEach(async ({ context, page, baseURL }) => {
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== new URL(baseURL!).origin) return route.abort();
    if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 503, json: { error: 'ISOLATED_HISTORY_TEST' } });
    return route.continue();
  });
  await page.clock.setFixedTime(new Date(fixedTime));
  await page.addInitScript(({ owner }) => {
    localStorage.setItem('hint_anon_id', owner);
    localStorage.setItem('hint_onboarding_complete_v3', '1');
    localStorage.setItem('hint.preferences.v1', JSON.stringify({ reduceMotion: true, soundAndHaptics: false }));
    localStorage.setItem('hint-language', 'en');
    localStorage.setItem('hint-theme', 'bright');
  }, { owner });
  await page.route('**/api/profile**', route => route.fulfill({ json: null }));
  await page.route('**/api/readings**', route => route.fulfill({ json: [] }));
});

async function assertExposed(page: Page, index: number) {
  await expect.poll(() => page.locator('.hr-filter').nth(index).evaluate(button => {
    const b = button.getBoundingClientRect(), row = button.parentElement!.getBoundingClientRect();
    const edges = [...document.querySelectorAll('.hr-filter-edge')].map(el => el.getBoundingClientRect());
    const nav = document.querySelector('nav')?.getBoundingClientRect();
    const covers = edges.some(e => b.left < e.right - 1 && b.right > e.left + 1 && b.top < e.bottom && b.bottom > e.top);
    return { horizontal: b.left >= row.left - 1 && b.right <= row.right + 1, vertical: b.top >= 0 && b.bottom <= (nav?.top ?? innerHeight), clearOfEdges: !covers };
  }), { message: `filter ${index} must be fully exposed` }).toEqual({ horizontal: true, vertical: true, clearOfEdges: true });
}

type GestureLog = { trustedTouches: number; scriptedTouches: number; scrolls: number };

test('touch swipes scroll the filter row in both directions', async ({ page, context, browserName }, info) => {
  expect(browserName, 'a moving touch sequence can only be injected in Chromium; run playwright.gesture.config.ts').toBe('chromium');
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/app/readings?hintPreview=embedded');
  await expect(page.locator('.hr-filter')).toHaveCount(5);
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('.hr-loading')).toHaveCount(0);

  const row = page.locator('.hr-filters');
  const filters = page.locator('.hr-filter');
  const position = () => row.evaluate(el => ({ scrollLeft: el.scrollLeft, furthest: el.scrollWidth - el.clientWidth }));
  // The row must overflow and rest at its start, or reaching the far end proves nothing.
  const resting = await position();
  expect(resting.scrollLeft).toBe(0);
  expect(resting.furthest).toBeGreaterThan(44);

  // Count what the page receives, so the scroll is tied to browser-delivered touch
  // input rather than to anything dispatched or scrolled from script.
  await row.evaluate(el => {
    const log: GestureLog = { trustedTouches: 0, scriptedTouches: 0, scrolls: 0 };
    (window as unknown as { hintGestureLog: GestureLog }).hintGestureLog = log;
    for (const type of ['touchstart', 'touchmove', 'touchend']) {
      el.addEventListener(type, event => { if (event.isTrusted) log.trustedTouches++; else log.scriptedTouches++; }, { passive: true });
    }
    el.addEventListener('scroll', () => { log.scrolls++; }, { passive: true });
  });
  const gestureLog = () => page.evaluate(() => (window as unknown as { hintGestureLog: GestureLog }).hintGestureLog);

  const cdp = await context.newCDPSession(page);
  const swipe = async (from: number, to: number) => {
    const box = (await row.boundingBox())!; const y = box.y + box.height / 2;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from, y }] });
    for (let n = 1; n <= 15; n++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from + (to - from) * n / 15, y }] }); await page.waitForTimeout(16); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };

  await swipe(310, 80);
  await assertExposed(page, 4);
  const afterForward = { ...await position(), ...await gestureLog() };
  expect(afterForward.scrollLeft).toBeGreaterThan(resting.scrollLeft);
  expect(afterForward.trustedTouches).toBeGreaterThan(2);
  expect(afterForward.scrolls).toBeGreaterThan(0);
  await filters.last().tap();
  await expect(filters.last()).toHaveAttribute('aria-pressed', 'true');

  // Read again after the tap, which also delivers touches and may nudge the row.
  const beforeBack = { ...await position(), ...await gestureLog() };
  await swipe(80, 310);
  await assertExposed(page, 0);
  const afterBack = { ...await position(), ...await gestureLog() };
  expect(afterBack.scrollLeft).toBeLessThan(beforeBack.scrollLeft);
  expect(afterBack.trustedTouches).toBeGreaterThan(beforeBack.trustedTouches + 2);
  expect(afterBack.scrolls).toBeGreaterThan(beforeBack.scrolls);
  expect(afterBack.scriptedTouches).toBe(0);
  // The swipes moved the row, not the selection.
  await expect(filters.last()).toHaveAttribute('aria-pressed', 'true');
  await info.attach('swipe-evidence', { body: JSON.stringify({ browser: browserName, resting, afterForward, beforeBack, afterBack }, null, 2), contentType: 'application/json' });
});
