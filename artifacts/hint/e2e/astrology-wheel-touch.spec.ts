import { expect, test, type Locator, type Page, type TestInfo } from "./fixtures";

// The natal wheel's chart points carry their own touch areas: 44 CSS px at any drawn size.
// Glyphs closer together than 44px cannot each own a whole area without moving the approved
// artwork, so crowded areas are shared along the midline and a touch goes to the nearest
// glyph. These tests measure the region each point really receives, not only its box.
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
      return { el, name: el.getAttribute("aria-label") ?? "", width: box.width, height: box.height, x: box.x + box.width / 2, y: box.y + box.height / 2 };
    });
    const frame = svg.getBoundingClientRect();
    const receiver = (x: number, y: number) => {
      const top = document.elementFromPoint(x, y);
      // An exact-longitude dot is a deliberate, tiny mouse target above the touch areas.
      if (top?.classList.contains("astro-traditional-anchor-hit")) return "dot";
      return buttons.find(button => button.el.contains(top))?.name ?? null;
    };
    const strays: string[] = [];
    // Centre-out samples on sixteen bearings, the last ring on the very edge of a 44px area.
    for (const button of buttons) for (let step = 0; step < 16; step++) for (const reach of [6, 12, 18, 22]) {
      const x = button.x + Math.cos(step * Math.PI / 8) * reach;
      const y = button.y + Math.sin(step * Math.PI / 8) * reach;
      if (x <= frame.left || x >= frame.right || y <= frame.top || y >= frame.bottom) continue;
      const ranked = buttons.map(other => ({ name: other.name, gap: Math.hypot(other.x - x, other.y - y) })).sort((a, b) => a.gap - b.gap);
      // A touch exactly on the line between two points may go to either.
      if (ranked.length > 1 && ranked[1].gap - ranked[0].gap < 1) continue;
      const got = receiver(x, y);
      if (got !== "dot" && got !== ranked[0].name) strays.push(`${reach}px from ${button.name} at bearing ${step * 22.5}°: expected ${ranked[0].name}, got ${got}`);
    }
    // How far each point's own region really runs from its centre along the screen axes.
    const reach = (button: (typeof buttons)[number], dx: number, dy: number) => {
      let owned = 0;
      for (let d = 0.5; d <= 22; d += 0.5) {
        const got = receiver(button.x + dx * d, button.y + dy * d);
        if (got !== button.name && got !== "dot") break;
        owned = d;
      }
      return owned;
    };
    return {
      strays,
      buttons: buttons.map(button => ({
        name: button.name, width: button.width, height: button.height, x: button.x, y: button.y,
        ownsCentre: receiver(button.x, button.y) === button.name,
        ownedWidth: reach(button, -1, 0) + reach(button, 1, 0),
        ownedHeight: reach(button, 0, -1) + reach(button, 0, 1),
        nearest: Math.min(...buttons.filter(other => other !== button).map(other => Math.hypot(other.x - button.x, other.y - button.y))),
      })),
    };
  });
}

/** What can honestly be promised for each point at the wheel's current size. */
async function expectTouchOwnership(wheel: Locator, info: TestInfo, label: string) {
  const { buttons, strays } = await measure(wheel);
  // Ten glyphs plus the Ascendant label, which stands in for the rising glyph.
  expect(buttons.map(button => button.name).sort()).toEqual(["Ascendant", "Jupiter", "Mars", "Mercury", "Moon", "Neptune", "Pluto", "Saturn", "Sun", "Uranus", "Venus"]);
  for (const button of buttons) {
    expect(button.width, `${button.name} touch width`).toBeGreaterThanOrEqual(44);
    expect(button.height, `${button.name} touch height`).toBeGreaterThanOrEqual(44);
    // Sized in CSS px: a larger or smaller drawing must not change the area.
    expect(Math.max(button.width, button.height), `${button.name} touch size`).toBeLessThan(47);
    expect(button.ownsCentre, `${button.name} receives a touch at its own centre`).toBe(true);
    // The region a point really receives: all 44px when it has room, and never less than
    // the full gap to its nearest neighbour when it does not.
    const promised = Math.min(44, button.nearest) - 1;
    expect(button.ownedWidth, `${button.name} owned width`).toBeGreaterThanOrEqual(promised);
    expect(button.ownedHeight, `${button.name} owned height`).toBeGreaterThanOrEqual(promised);
  }
  expect(strays, "A touch within a point's 44px area goes to the nearest point").toEqual([]);
  const shared = buttons.filter(button => Math.min(button.ownedWidth, button.ownedHeight) < 44);
  await info.attach(`touch-regions-${label}`, { contentType: "application/json", body: JSON.stringify({
    viewport: info.project.use.viewport, label, fullyOwned44px: buttons.length - shared.length, sharedBelow44px: shared.length,
    points: buttons.map(({ name, ownedWidth, ownedHeight, nearest }) => ({ name, ownedWidth, ownedHeight, nearestNeighbourPx: Math.round(nearest * 10) / 10 })),
  }, null, 2) });
  return { buttons, shared };
}

for (const reduced of [false, true]) {
  test(`Natal wheel spread points own a whole 44px region wherever they have room reducedMotion=${reduced}`, async ({ page }, info) => {
    const wheel = await openChart(page, "spread", { theme: reduced ? "dark" : "bright", reduced });
    const { buttons } = await expectTouchOwnership(wheel, info, "spread");
    // Points with a clear 44px around them own every pixel of it.
    const roomy = buttons.filter(button => button.nearest >= 45);
    expect(roomy.length).toBeGreaterThan(0);
    for (const button of roomy) expect(Math.min(button.ownedWidth, button.ownedHeight), `${button.name} owns its whole area`).toBeGreaterThanOrEqual(44);
    await wheel.screenshot({ path: info.outputPath("wheel-spread.png"), animations: "disabled" });
  });

  test(`Natal wheel crowded points share touch regions by nearest glyph reducedMotion=${reduced}`, async ({ page }, info) => {
    const wheel = await openChart(page, "crowded", { theme: reduced ? "dark" : "bright", reduced });
    const { shared } = await expectTouchOwnership(wheel, info, "crowded");
    // Known limit, recorded rather than hidden: glyphs 13° apart sit closer than 44px, so
    // these points do not each own a whole 44px region while the approved layout stands.
    expect(shared.length, "The crowded fixture really shares regions").toBeGreaterThan(0);
    info.annotations.push({ type: "limitation", description: `${shared.length} crowded points own less than 44px on one axis: ${shared.map(button => `${button.name} ${button.ownedWidth}x${button.ownedHeight}`).join(", ")}` });
    await wheel.screenshot({ path: info.outputPath("wheel-crowded.png"), animations: "disabled" });
  });
}

test("Natal wheel touch regions follow the wheel when it is resized", async ({ page }, info) => {
  const wheel = await openChart(page, "crowded");
  const start = page.viewportSize()!;
  for (const width of [320, 430, start.width]) {
    await page.setViewportSize({ width, height: start.height });
    await wheel.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
    // Areas are re-measured after layout; wait for them to match the new drawn size.
    await expect.poll(async () => (await wheel.getByRole("button", { name: "Sun", exact: true }).boundingBox())!.width).toBeGreaterThanOrEqual(44);
    await expect.poll(async () => (await wheel.getByRole("button", { name: "Sun", exact: true }).boundingBox())!.width).toBeLessThan(47);
    await expectTouchOwnership(wheel, info, `crowded-resized-${width}`);
  }
});

test("Natal wheel crowded points open the one that was touched", async ({ page }) => {
  const wheel = await openChart(page, "crowded");
  const { buttons } = await measure(wheel);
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
    const box = (await button.boundingBox())!;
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
