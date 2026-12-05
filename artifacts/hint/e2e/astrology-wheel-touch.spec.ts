import { expect, test, type Locator, type Page, type TestInfo } from "./fixtures";

// The natal wheel's nominal touch circles have a 44 CSS px diameter at any drawn size.
// Crowded circles share space along the midline; exact-longitude dots retain their own
// body's selection above those circles. Measure actual receivers and axial spans, not
// exclusive ownership of every pixel inside a bounding box or a complete 44px region.
const owner = "astrology-wheel-touch-fictional-owner";
const profile = { id: owner, name: "Marisol — fictional touch review", birthDate: "1995-05-15", birthTime: "10:20", birthPlace: "Chicago, Illinois, United States", latitude: 41.87, longitude: -87.62, timezone: "America/Chicago", timezoneOffset: -5, createdAt: "2026-09-01T00:00:00Z", updatedAt: "2026-09-01T00:00:00Z" };
const bodyIds = ["sun", "moon", "rising", "mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto"];
const signs = ["taurus", "gemini", "cancer", "leo", "virgo", "libra", "scorpio", "sagittarius", "capricorn", "aquarius", "pisces", "aries"];
const layouts = {
  // Every point within one degree: glyphs sit 13° apart, closer together than a fingertip.
  crowded: bodyIds.map((body, i) => ({ body, sign: "taurus", degree: i * 0.1, house: 1, retrograde: body === "mercury" })),
  // Points around the whole wheel, including some with no near neighbour.
  spread: bodyIds.map((body, i) => ({ body, sign: signs[(i * 5) % 12], degree: (i * 7) % 30, house: 1 })),
};
type Layout = keyof typeof layouts;

async function openChart(page: Page, layout: Layout, { theme = "bright", reduced = false } = {}) {
  await page.addInitScript(({ owner, profile, theme, reduced }) => {
    localStorage.setItem("hint_anon_id", owner);
    localStorage.setItem("hint_onboarding_complete_v3", "1");
    localStorage.setItem("hint_launch_seen_v2", "1");
    localStorage.setItem("hint-language", "en");
    localStorage.setItem("hint-theme", theme);
    localStorage.setItem("hint.preferences.v1", JSON.stringify({ reduceMotion: reduced, soundAndHaptics: false }));
    localStorage.setItem(`hint_birth_profile_v3:${owner}`, JSON.stringify(profile));
  }, { owner, profile, theme, reduced });
  await page.emulateMedia({ reducedMotion: reduced ? "reduce" : "no-preference" });
  await page.route("**/api/astro/natal", route => route.fulfill({ json: {
    source: "astrologyapi", mode: "live", cached: false, fetchedAt: "2026-09-10T12:00:00Z", profileHash: `fictional-${layout}`,
    calculation: { zodiacSystem: "tropical", requestedHouseSystem: "placidus", houseSystem: null, returned: { placements: 11, houses: 12, aspects: 1 } },
    chart: { placements: layouts[layout], houses: signs.map((sign, i) => ({ house: i + 1, sign, degree: 0.2 })), aspects: [{ from: "sun", to: "moon", type: "conjunction", orb: 0.1 }], elementBalance: {}, modalityBalance: {} },
  } }));
  await page.route("**/api/astro/transits", route => route.fulfill({ json: { source: "astrologyapi", mode: "live", date: "2026-09-10", transits: [] } }));
  await page.route("**/api/profile**", route => route.fulfill({ json: { ...profile, anonId: owner } }));
  await page.goto("/app/astrology?hintPreview=embedded&tab=chart");
  const wheel = page.getByTestId("astro-wheel");
  await expect(wheel).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await expect(page.getByTestId("astrology-screen")).toHaveAttribute("data-motion", reduced ? "off" : "on");
  await wheel.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
  return wheel;
}

/** Measures real hit-testing, not only boxes: who receives a touch at and around each point. */
function measure(wheel: Locator) {
  return wheel.evaluate(svg => {
    const buttons = [...svg.querySelectorAll('[role="button"]')].map(el => {
      const box = el.getBoundingClientRect();
      const body = el.closest(".astro-traditional-point")?.getAttribute("data-body") ?? "rising";
      return { el, body, name: el.getAttribute("aria-label") ?? "", width: box.width, height: box.height, x: box.x + box.width / 2, y: box.y + box.height / 2, at: [box.x, box.y, box.width, box.height].join() };
    });
    const frame = svg.getBoundingClientRect();
    // Every sample below is placed from the centres read above. Once a target has moved,
    // those centres are stale and the samples describe the movement, not the touch area.
    // Each readback that differs is kept, with where in the measurement it was noticed.
    const movement: { noticedAfter: string; moved: { name: string; capturedBox: string; boxNow: string }[] }[] = [];
    const stillWhereCaptured = (noticedAfter: string) => {
      const moved = buttons.flatMap(({ el, name, at }) => {
        const box = el.getBoundingClientRect();
        const boxNow = [box.x, box.y, box.width, box.height].join();
        return boxNow === at ? [] : [{ name, capturedBox: at, boxNow }];
      });
      if (moved.length) movement.push({ noticedAfter, moved });
    };
    const receiver = (x: number, y: number) => {
      const top = document.elementFromPoint(x, y);
      // A longitude dot selects its actual body, which may differ from the nearest glyph.
      if (top?.classList.contains("astro-traditional-anchor-hit")) return { body: top.getAttribute("data-body"), dot: true };
      return { body: buttons.find(button => button.el.contains(top))?.body ?? null, dot: false };
    };
    const strays: string[] = [];
    // Centre-out samples on sixteen bearings, up to the nominal circle's 22px radius.
    for (const button of buttons) for (let step = 0; step < 16; step++) for (const reach of [6, 12, 18, 22]) {
      const x = button.x + Math.cos(step * Math.PI / 8) * reach;
      const y = button.y + Math.sin(step * Math.PI / 8) * reach;
      if (x <= frame.left || x >= frame.right || y <= frame.top || y >= frame.bottom) continue;
      const ranked = buttons.map(other => ({ body: other.body, name: other.name, gap: Math.hypot(other.x - x, other.y - y) })).sort((a, b) => a.gap - b.gap);
      // A touch exactly on the line between two points may go to either.
      if (ranked.length > 1 && ranked[1].gap - ranked[0].gap < 1) continue;
      const got = receiver(x, y);
      // Intended dot selections are reported separately below, not nearest-glyph failures.
      if (!got.dot && got.body !== ranked[0].body) strays.push(`${reach}px from ${button.name} at bearing ${step * 22.5}°: expected ${ranked[0].name}, got ${got.body}`);
    }
    stillWhereCaptured("bearing samples");
    // Continuous owned reach along each screen axis only, sampled every 0.5px.
    // Another body's dot interrupts that reach; matching-body dots count as owned.
    // These spans do not establish ownership of points off the axes.
    // The sample that ends each reach is kept: where it was and who received it.
    const reachEndedAt: { name: string; dx: number; dy: number; distancePx: number; x: number; y: number; receivedBy: string | null; dot: boolean }[] = [];
    const reach = (button: (typeof buttons)[number], dx: number, dy: number) => {
      let owned = 0;
      for (let d = 0.5; d <= 22; d += 0.5) {
        const x = button.x + dx * d;
        const y = button.y + dy * d;
        const got = receiver(x, y);
        if (got.body !== button.body) { reachEndedAt.push({ name: button.name, dx, dy, distancePx: d, x, y, receivedBy: got.body, dot: got.dot }); break; }
        owned = d;
      }
      return owned;
    };
    // Record intended dot selections on a 1px grid inside each nominal circle, including
    // off-axis interception that a 44px axial span cannot reveal. Counts are samples,
    // not an exhaustive area measurement or a claim that other-body dots belong here.
    const dotSamples = (button: (typeof buttons)[number]) => {
      let matchingBody = 0;
      const otherBodies: Record<string, number> = {};
      for (let dx = -22; dx <= 22; dx++) for (let dy = -22; dy <= 22; dy++) {
        if (dx * dx + dy * dy > 22 * 22) continue;
        const got = receiver(button.x + dx, button.y + dy);
        if (!got.dot) continue;
        if (got.body === button.body) matchingBody++;
        else {
          const body = got.body ?? "unknown";
          otherBodies[body] = (otherBodies[body] ?? 0) + 1;
        }
      }
      return { matchingBody, otherBodies };
    };
    const measured = buttons.map(button => {
      const point = {
        name: button.name, body: button.body, width: button.width, height: button.height, x: button.x, y: button.y,
        ownsCentre: receiver(button.x, button.y).body === button.body,
        horizontalAxisOwnedSpanPx: reach(button, -1, 0) + reach(button, 1, 0),
        verticalAxisOwnedSpanPx: reach(button, 0, -1) + reach(button, 0, 1),
        longitudeDotSamples: dotSamples(button),
        nearest: Math.min(...buttons.filter(other => other !== button).map(other => Math.hypot(other.x - button.x, other.y - button.y))),
        capturedBox: button.at,
      };
      // Checked after each point, so a wheel that moves and returns is still caught.
      stillWhereCaptured(button.name);
      return point;
    });
    return { strays, buttons: measured, reachEndedAt, movement, geometryHeld: movement.length === 0 };
  });
}

/**
 * Touch areas are measured on a wheel at rest. The page entrance carries the wheel 5px, and
 * a 44.5px area has only 0.25px to spare at ±22px: a centre read before that travel ends
 * puts the outermost samples outside an area that never shrank. Wait for the wheel's finite
 * animations, then for every point to hold its place across consecutive frames. This only
 * waits for the approved motion; it never pauses, seeks, shortens or disables it.
 */
function comeToRest(wheel: Locator) {
  return wheel.evaluate(async svg => {
    const started = performance.now();
    const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    const pause = (ms: number) => new Promise<boolean>(resolve => setTimeout(() => resolve(false), ms));
    const finite = document.getAnimations().filter(animation => {
      const target = animation.effect instanceof KeyframeEffect ? animation.effect.target : null;
      return !!target && (target.contains(svg) || svg.contains(target)) && Number.isFinite(animation.effect?.getComputedTiming().endTime ?? Infinity);
    });
    // A paused or cancelled animation never finishes; the frame comparison below decides.
    const finiteAnimationsFinished = await Promise.race([Promise.allSettled(finite.map(animation => animation.finished)).then(() => true), pause(3000)]);
    const position = () => [svg, ...svg.querySelectorAll('[role="button"]')].map(el => { const box = el.getBoundingClientRect(); return [box.x, box.y, box.width, box.height].join(); }).join(";");
    const firstPosition = position();
    let lastPosition = firstPosition, same = 0, framesCompared = 0, framesThatMoved = 0;
    for (const deadline = performance.now() + 3000; same < 3 && performance.now() < deadline;) {
      await frame();
      const now = position();
      framesCompared++;
      if (now === lastPosition) same++;
      else { same = 0; framesThatMoved++; }
      lastPosition = now;
    }
    return { rested: same >= 3, finiteAnimations: finite.length, finiteAnimationsFinished, framesCompared, framesThatMoved, firstPosition, lastPosition, waitedMs: Math.round(performance.now() - started) };
  });
}

/**
 * A measurement taken while the wheel moved says nothing about its touch areas, whatever it
 * found: set it aside, wait for rest and measure again, at most three times. A measurement of
 * a wheel that held still is final. No result is ever retried for being under 44px.
 * Every attempt is attached in full before it is set aside, retried or asserted, so neither
 * a later passing measurement nor a terminal failure can replace what an attempt found.
 */
async function measureAtRest(wheel: Locator, info: TestInfo, label: string) {
  for (let attempt = 1; ; attempt++) {
    const rest = await comeToRest(wheel);
    const measurement = rest.rested ? await measure(wheel) : null;
    const usable = !!measurement?.geometryHeld;
    await info.attach(`touch-measurement-${label}-attempt-${attempt}`, { contentType: "application/json", body: JSON.stringify({
      viewport: info.project.use.viewport, label, attempt, usable,
      notUsedBecause: usable ? null
        : measurement ? "A target moved while it was being measured, so the samples were placed from stale centres. This is invalid measurement evidence, not an application finding."
        : "The wheel did not come to rest, so nothing was measured. This is invalid measurement evidence, not an application finding.",
      rest, measurement,
    }, null, 2) });
    expect(rest.rested, "The wheel comes to rest after its entrance").toBe(true);
    if (usable) {
      const { geometryHeld, movement, ...measured } = measurement!;
      return { ...measured, discardedForMovement: attempt - 1 };
    }
    expect(attempt, "The wheel holds still for one complete measurement within three attempts").toBeLessThan(3);
  }
}

/** Check the existing axial thresholds; record dot interception without claiming full areas. */
async function expectTouchReach(wheel: Locator, info: TestInfo, label: string) {
  const { buttons, strays, discardedForMovement } = await measureAtRest(wheel, info, label);
  // Ten glyphs plus the Ascendant label, which stands in for the rising glyph.
  expect(buttons.map(button => button.name).sort()).toEqual(["Ascendant", "Jupiter", "Mars", "Mercury", "Moon", "Neptune", "Pluto", "Saturn", "Sun", "Uranus", "Venus"]);
  for (const button of buttons) {
    expect(button.width, `${button.name} touch width`).toBeGreaterThanOrEqual(44);
    expect(button.height, `${button.name} touch height`).toBeGreaterThanOrEqual(44);
    // Sized in CSS px: a larger or smaller drawing must not change the area.
    expect(Math.max(button.width, button.height), `${button.name} touch size`).toBeLessThan(47);
    expect(button.ownsCentre, `${button.name} receives a touch at its own centre`).toBe(true);
    // Retain the same minimum axial span relative to the nearest neighbour.
    const promised = Math.min(44, button.nearest) - 1;
    expect(button.horizontalAxisOwnedSpanPx, `${button.name} horizontal owned axial span`).toBeGreaterThanOrEqual(promised);
    expect(button.verticalAxisOwnedSpanPx, `${button.name} vertical owned axial span`).toBeGreaterThanOrEqual(promised);
  }
  expect(strays, "Sampled touches outside longitude-dot targets go to the nearest glyph").toEqual([]);
  const belowAxial44 = buttons.filter(button => Math.min(button.horizontalAxisOwnedSpanPx, button.verticalAxisOwnedSpanPx) < 44);
  await info.attach(`touch-regions-${label}`, { contentType: "application/json", body: JSON.stringify({
    viewport: info.project.use.viewport, label,
    measurement: "Continuous axial spans at 0.5px steps; longitude-dot samples on a 1px grid within radius 22px. Neither proves exclusive ownership of a full region.",
    bothAxisSpansAtLeast44px: buttons.length - belowAxial44.length, below44pxOnAnAxis: belowAxial44.length,
    measuredAtRest: true, measurementsDiscardedForMovement: discardedForMovement,
    points: buttons.map(({ name, body, horizontalAxisOwnedSpanPx, verticalAxisOwnedSpanPx, longitudeDotSamples, nearest }) => ({ name, body, horizontalAxisOwnedSpanPx, verticalAxisOwnedSpanPx, longitudeDotSamples, nearestNeighbourPx: Math.round(nearest * 10) / 10 })),
  }, null, 2) });
  return { buttons, belowAxial44 };
}

for (const reduced of [false, true]) {
  test(`Natal wheel spread points retain 44px axial reach where neighbours allow reducedMotion=${reduced}`, async ({ page }, info) => {
    const wheel = await openChart(page, "spread", { theme: reduced ? "dark" : "bright", reduced });
    const { buttons } = await expectTouchReach(wheel, info, "spread");
    // Keep the existing 44px assertion on both axes for sufficiently separated glyphs.
    // Off-axis longitude dots are still reported and can select another body.
    const roomy = buttons.filter(button => button.nearest >= 45);
    expect(roomy.length).toBeGreaterThan(0);
    for (const button of roomy) expect(Math.min(button.horizontalAxisOwnedSpanPx, button.verticalAxisOwnedSpanPx), `${button.name} owned span on both axes`).toBeGreaterThanOrEqual(44);
    await wheel.screenshot({ path: info.outputPath("wheel-spread.png"), animations: "disabled" });
  });

  test(`Natal wheel crowded points share touch regions by nearest glyph reducedMotion=${reduced}`, async ({ page }, info) => {
    const wheel = await openChart(page, "crowded", { theme: reduced ? "dark" : "bright", reduced });
    const { belowAxial44 } = await expectTouchReach(wheel, info, "crowded");
    // Known limit, recorded rather than hidden: glyphs 13° apart sit closer than 44px, so
    // these points do not each own a whole 44px region while the approved layout stands.
    expect(belowAxial44.length, "The crowded fixture really has shortened axial spans").toBeGreaterThan(0);
    info.annotations.push({ type: "limitation", description: `${belowAxial44.length} crowded points have less than 44px continuous owned reach on an axis: ${belowAxial44.map(button => `${button.name} ${button.horizontalAxisOwnedSpanPx}x${button.verticalAxisOwnedSpanPx}`).join(", ")}. Longitude-dot interception is recorded separately; axial spans are not full-region ownership.` });
    await wheel.screenshot({ path: info.outputPath("wheel-crowded.png"), animations: "disabled" });
  });
}

test("Natal wheel Mars keeps 44px axial reach in a frame of its natural entrance", async ({ page }, info) => {
  // Imported here: the bounded Mars diagnostic reuses this file's header verbatim.
  const { armTouchFrame, touchFrameFailures } = await import("./support/touch-frame");
  // Armed before navigation. One frame of the unmodified entrance is sampled from that
  // frame's own geometry and read back after every sample; nothing is paused or retried.
  await page.addInitScript(armTouchFrame, { requested: { name: "entrance", min: 0.05, max: 0.95 } });
  await openChart(page, "spread");
  const frame: any = await page.waitForFunction(() => !!(window as any).__touchFrameResult, undefined, { timeout: 6000 })
    .then(() => page.evaluate(() => (window as any).__touchFrameResult))
    .catch(error => ({ outcome: "missing", reason: `The sampler returned no result: ${error}` }));
  const failures = touchFrameFailures(frame);
  // Every sample must share the first sample's geometry, before and after its hit test, so
  // a wheel that moved and returned between samples does not count as a measured frame.
  const hits: any[] = Array.isArray(frame.hits) ? frame.hits : [];
  const first = JSON.stringify(hits[0]?.pre);
  if (hits.some(hit => JSON.stringify(hit.pre) !== first || JSON.stringify(hit.post) !== first)) failures.push("coverage: geometry changed between samples");
  // Kept whole before anything is asserted: every sample with its coordinates, receiver and
  // geometry before and after, every frame the sampler watched, and every reason it gave.
  const notMeasured = failures.some(failure => failure.startsWith("coverage:"));
  await info.attach("mars-entrance-frame", { contentType: "application/json", body: JSON.stringify({
    viewport: info.project.use.viewport, usable: !notMeasured, failures,
    finding: failures.length === 0 ? "A measured entrance frame kept 44px reach."
      : notMeasured ? "No usable entrance frame: missing, errored or invalid observation. The test fails; this is invalid measurement evidence, not an application finding."
      : "A validly measured entrance frame failed the 44px requirement.",
    frame,
  }, null, 2) });
  // An entrance frame that was not captured, errored or moved has shown nothing about the
  // moving wheel, so it fails here exactly as a measured frame under 44px does.
  expect(failures, "One frame of the natural entrance is measured and keeps strict 44px reach").toEqual([]);
});

test("Natal wheel touch regions follow the wheel when it is resized", async ({ page }, info) => {
  const wheel = await openChart(page, "crowded");
  const start = page.viewportSize()!;
  for (const width of [320, 430, start.width]) {
    await page.setViewportSize({ width, height: start.height });
    await wheel.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
    // Areas are re-measured after layout; wait for them to match the new drawn size.
    // WebKit's protocol boundingBox can under-report an SVG group's clipped
    // geometry after resizing. Use the same DOM geometry as measure() and the
    // actual point-by-point hit tests below; keep both bounds in one sample.
    await expect.poll(() => wheel.getByRole("button", { name: "Sun", exact: true }).evaluate(el => {
      const width = el.getBoundingClientRect().width;
      return { minimum: width >= 44, maximum: width < 47 };
    })).toEqual({ minimum: true, maximum: true });
    await expectTouchReach(wheel, info, `crowded-resized-${width}`);
  }
});

test("Natal wheel crowded points open the one that was touched", async ({ page }, info) => {
  const wheel = await openChart(page, "crowded");
  // The taps below land on these coordinates, so they are read from the wheel at rest.
  const { buttons } = await measureAtRest(wheel, info, "crowded-tap-coordinates");
  const sun = buttons.find(button => button.name === "Sun")!;
  const neighbour = buttons.filter(button => button !== sun).sort((a, b) => Math.hypot(a.x - sun.x, a.y - sun.y) - Math.hypot(b.x - sun.x, b.y - sun.y))[0];
  expect(Math.hypot(neighbour.x - sun.x, neighbour.y - sun.y), "The fixture really is crowded").toBeLessThan(44);
  const dialog = page.getByRole("dialog");
  const touchBetween = async (share: number, expected: string) => {
    await page.touchscreen.tap(sun.x + (neighbour.x - sun.x) * share, sun.y + (neighbour.y - sun.y) * share);
    await expect(dialog.getByRole("heading", { level: 2 })).toContainText(expected);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
  };
  await touchBetween(0, "Sun");
  await touchBetween(0.35, "Sun");
  await touchBetween(0.65, neighbour.name);
  await touchBetween(1, neighbour.name);
  const ascendant = buttons.find(button => button.name === "Ascendant")!;
  await page.touchscreen.tap(ascendant.x, ascendant.y);
  await expect(page).toHaveURL(/body=rising/);
  await expect(dialog).toContainText("Ascendant");
});

test("Natal wheel enlarged view sizes touch areas for its own scale and lists every point full-size", async ({ page }) => {
  await openChart(page, "crowded");
  await page.locator(".astro-natal-expand").click();
  const enlarged = page.getByRole("dialog").getByTestId("astro-wheel");
  await expect(enlarged).toBeVisible();
  const sun = enlarged.getByRole("button", { name: "Sun", exact: true });
  await sun.evaluate(el => el.scrollIntoView({ block: "center", inline: "center", behavior: "instant" }));
  await page.evaluate(async () => { await Promise.allSettled(document.getAnimations().filter(animation => Number.isFinite(animation.effect?.getComputedTiming().iterations ?? Infinity)).map(animation => animation.finished)); });
  for (const button of await enlarged.getByRole("button").all()) {
    const box = await button.evaluate(el => el.getBoundingClientRect().toJSON());
    const name = await button.getAttribute("aria-label");
    expect(box.width, `${name} touch width`).toBeGreaterThanOrEqual(44);
    expect(box.height, `${name} touch height`).toBeGreaterThanOrEqual(44);
    // Sized in CSS px: a larger drawing must not inflate the areas and deepen their overlap.
    expect(Math.max(box.width, box.height), `${name} touch size`).toBeLessThan(50);
  }
  // The list beside the enlarged wheel is the full-size route to points that share a region.
  const rows = page.getByRole("dialog").locator(".astro-placement-list button");
  await expect(rows).toHaveCount(11);
  for (const row of await rows.all()) {
    const box = (await row.boundingBox())!;
    expect(Math.min(box.width, box.height), `${(await row.innerText()).split("\n")[0]} list row`).toBeGreaterThanOrEqual(44);
  }
  await sun.tap();
  await expect(page.getByRole("dialog").getByRole("heading", { level: 2 })).toContainText("Sun");
  await expect(page.getByRole("dialog").getByTestId("astro-wheel")).toHaveCount(0);
});

test("Natal wheel keyboard focus, activation and focus return are unchanged", async ({ page }) => {
  const wheel = await openChart(page, "spread");
  const sun = wheel.getByRole("button", { name: "Sun", exact: true });
  await page.keyboard.press("Tab");
  await sun.focus();
  await expect(sun).toBeFocused();
  // The focus ring stays the glyph's own small ring; the touch area is never painted.
  const paint = await sun.evaluate(el => {
    const style = (selector: string) => { const node = el.querySelector(selector); return node ? getComputedStyle(node).fill : null; };
    return { focusVisible: el.matches(":focus-visible"), ring: style("circle:not(.astro-wheel-hit)"), touch: style(".astro-wheel-hit") };
  });
  expect(paint.focusVisible).toBe(true);
  expect(paint.ring).not.toMatch(/^(none|transparent|rgba\(0, 0, 0, 0\))$/);
  expect(paint.touch).toBe("none");
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { level: 2 })).toContainText("Sun");
  // The page behind an open dialog is hidden from role queries, so read the glyph directly.
  await expect(wheel.locator('[aria-label="Sun"]')).toHaveAttribute("aria-pressed", "true");
  expect(await dialog.evaluate(el => el.contains(document.activeElement))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(sun).toBeFocused();
  await page.keyboard.press("Space");
  await expect(dialog.getByRole("heading", { level: 2 })).toContainText("Sun");
});
