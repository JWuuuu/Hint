// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { URL } from "node:url";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { LanguageProvider } from "../../lib/i18n";
import { HomeCheckIn } from "../../modules/home/components/HomeCheckIn";
import { SettingsList } from "../../modules/me/components/SettingsList";
import { ROOM_BACKGROUNDS } from "../../modules/tarot/logic/roomBackgrounds";
import {
  PICK_WHEEL_CARD_W, PICK_WHEEL_CARD_H, PICK_WHEEL_CARD_W_ZOOM, PICK_WHEEL_CARD_H_ZOOM,
} from "../../modules/tarot/logic/pickWheelGeometry";

const css = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

beforeAll(() => {
  expect(css("../../index.css")).toContain('@import "./components/app/controls.css"');
  const style = document.createElement("style");
  // The original night inks are defined on the app root, outside controls.css.
  const palette = [...css("../../index.css").matchAll(/^\[data-hint-theme="dark"\] \{[^}]+\}/gm)]
    .map(match => match[0]).join("\n");
  style.textContent = palette + "\n" + [
    "./controls.css",
    "../../modules/home/components/home-dashboard.css",
    "../../modules/home/components/home-check-in.css",
    "../../modules/me/me.css",
    "../../modules/readings/readings.css",
    "../../modules/tarot/components/tarot-room-theme.css",
    "../../modules/tarot/components/tarot-reading-layout.css",
    "./mascot-dock.css",
    "../mascot/hint-guide.css",
  ].map(css).join("\n");
  document.head.append(style);
});
afterEach(() => {
  cleanup();
  delete document.documentElement.dataset.hintTheme;
});

// jsdom exposes the declared CSS bounds, not WebKit layout or hit testing.
function checkTargets(root: ParentNode) {
  const targets = root.querySelectorAll("button, a[href], summary, select, textarea, input:not([type=checkbox]), label:has(input[type=checkbox]), [role=menuitem]");
  expect(targets.length).toBeGreaterThan(0);
  for (const target of targets) {
    const style = getComputedStyle(target);
    for (const size of [style.minWidth, style.minHeight]) {
      expect(size, target.outerHTML.slice(0, 140)).toMatch(/^\d+px$/);
      expect(parseFloat(size), target.outerHTML.slice(0, 140)).toBeGreaterThanOrEqual(44);
    }
  }
}

function token(style: CSSStyleDeclaration, name: string): string {
  const value = style.getPropertyValue(name).trim();
  expect(value, name).not.toBe("");
  const alias = /^var\((--[\w-]+)\)$/.exec(value);
  return alias ? token(style, alias[1]!) : value;
}

function rgb(hex: string) {
  expect(hex).toMatch(/^#[\da-f]{6}$/i);
  return [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16) / 255);
}

function over(ink: number[], paper: number[], alpha: number) {
  return ink.map((value, i) => value * alpha + paper[i]! * (1 - alpha));
}

function surfaceColors(value: string, behind: number[][]) {
  // CSSOM serializes the check-in sheet's gradient stops as rgb() and its
  // selected-day tint as rgba(). Check both ends of the sheet under each tint.
  return [...value.matchAll(/rgba?\(([^)]+)\)/g)].flatMap(match => {
    const channels = match[1]!.split(",").map(Number);
    const color = channels.slice(0, 3).map(channel => channel / 255);
    return behind.map(bg => over(color, bg, channels[3] ?? 1));
  });
}

function checkLabel(element: Element, surfaces: number[][], minimum = 4.5) {
  expect(surfaces.length).toBeGreaterThan(0);
  const style = getComputedStyle(element);
  const ink = token(style, "color");
  expect(style.opacity).toBe("1");
  if (ink.startsWith("rgb")) {
    for (const surface of surfaces) {
      const [color] = surfaceColors(ink, [surface]);
      expect(color, ink).toBeDefined();
      checkPair(color!, surface, minimum);
    }
    return;
  }
  checkContrast(ink, surfaces, minimum);
}

function luminance(channels: number[]) {
  const linear = channels.map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
  return .2126 * linear[0]! + .7152 * linear[1]! + .0722 * linear[2]!;
}

function checkContrast(ink: string, surfaces: number[][], minimum = 4.5) {
  expect(surfaces.length).toBeGreaterThan(0);
  for (const surface of surfaces) checkPair(rgb(ink), surface, minimum);
}

function checkPair(ink: number[], surface: number[], minimum: number) {
  const text = luminance(ink);
  const background = luminance(surface);
  const ratio = (Math.max(text, background) + .05) / (Math.min(text, background) + .05);
  const value = (color: number[]) => color.map(channel => Math.round(channel * 255));
  expect(ratio, `rgb(${value(ink)}) on rgb(${value(surface)})`).toBeGreaterThanOrEqual(minimum);
}

it("keeps the previous letter date together on phones at standard size", () => {
  const { container } = render(<p className="hint-home-card-copy">
    Your last letter: The Sun, <time dateTime="2026-12-11">Dec 11</time>
  </p>);
  const root = document.documentElement;
  const date = container.querySelector("time")!;
  expect(getComputedStyle(date).whiteSpace).toBe("nowrap");
  try {
    root.dataset.hintLargeText = "true";
    expect(getComputedStyle(date).whiteSpace).not.toBe("nowrap");
    delete root.dataset.hintLargeText;
    root.dataset.hintIpad = "regular";
    expect(getComputedStyle(date).whiteSpace).not.toBe("nowrap");
  } finally {
    delete root.dataset.hintLargeText;
    delete root.dataset.hintIpad;
  }
});

it("uses the compact scale for enlarged Today tile captions without moving the grid", () => {
  const { container } = render(<div className="hint-home-spaces-grid">
    <a className="hint-home-space">
      <span className="hint-home-space-copy">
        <span className="hint-home-space-title">Tarot Room</span>
        <span className="hint-home-space-description">Questions &amp; spreads</span>
      </span>
    </a>
  </div>);
  const root = document.documentElement;
  const grid = container.querySelector(".hint-home-spaces-grid")!;
  const copy = container.querySelector(".hint-home-space-copy")!;
  const columns = getComputedStyle(grid).gridTemplateColumns;
  const caption = () => getComputedStyle(copy).getPropertyValue("--hint-body-type").trim();
  const standard = caption();
  try {
    root.dataset.hintLargeText = "true";
    expect(caption()).toBe("var(--hint-compact-type)");
    expect(getComputedStyle(grid).gridTemplateColumns).toBe(columns);
    root.dataset.hintIpad = "regular";
    expect(caption()).toBe(standard);
  } finally {
    delete root.dataset.hintLargeText;
    delete root.dataset.hintIpad;
  }
});

it("lets enlarged Today text use the width below an opened card on a phone", () => {
  const { container } = render(<section className="hint-home-hero" data-revealed="true">
    <div className="hint-home-hero-copy">
      <p className="hint-home-card-copy">Hope is allowed back. Even small. Even just for tonight.</p>
    </div>
    <button className="hint-home-revealed-card">View card again</button>
  </section>);
  const root = document.documentElement;
  const hero = container.querySelector("section")!;
  const copy = container.querySelector("p")!;
  const card = container.querySelector("button")!;
  const cardBounds = () => {
    const { top, right, width, height } = getComputedStyle(card);
    return [top, right, width, height];
  };
  const original = cardBounds();
  const standard = getComputedStyle(copy).maxWidth;
  try {
    root.dataset.hintLargeText = "true";
    expect(getComputedStyle(copy).maxWidth).toBe("none");
    expect(getComputedStyle(copy).display).toBe("block");
    expect(getComputedStyle(copy.parentElement!).width).toBe("100%");
    expect(cardBounds()).toEqual(original);
    hero.dataset.revealed = "false";
    expect(getComputedStyle(copy).maxWidth).toBe(standard);
    hero.dataset.revealed = "true";
    root.dataset.hintIpad = "regular";
    expect(getComputedStyle(copy).maxWidth).toBe(standard);
  } finally {
    delete root.dataset.hintLargeText;
    delete root.dataset.hintIpad;
  }
});

describe.each(["bright", "dark"] as const)("%s touch controls", theme => {
  beforeEach(() => { document.documentElement.dataset.hintTheme = theme; });

  it("reserves a full target for each date and the calendar's portalled controls", () => {
    render(<LanguageProvider><div className="hint-home-content">
      <HomeCheckIn today="2026-12-12" receipt={null} ready={false} revealing={false} onReveal={() => {}} />
    </div></LanguageProvider>);
    checkTargets(document);
    fireEvent.click(document.querySelector(".hint-home-checkin-label")!);
    const calendar = screen.getByRole("dialog");
    expect(calendar.querySelectorAll(".hint-home-checkin-date")).toHaveLength(31);
    checkTargets(calendar);
    const paper = surfaceColors(getComputedStyle(calendar).backgroundImage, [rgb("#ffffff")]);
    expect(paper).toHaveLength(2);
    for (const selector of ["h2", "h2 + p", ".hint-home-checkin-weekday", ".hint-home-checkin-storage", ".hint-home-checkin-day-details p"]) {
      checkLabel(calendar.querySelector(selector)!, paper);
    }
    const tile = calendar.querySelector(".hint-home-checkin-stats > div")!;
    const tilePaper = surfaceColors(getComputedStyle(tile).backgroundColor, paper);
    checkLabel(tile.querySelector("strong")!, tilePaper, 3);
    checkLabel(tile.querySelector("span")!, tilePaper);
    const future = calendar.querySelector('.hint-home-checkin-date[data-future="true"]')!;
    checkLabel(future, paper);
    fireEvent.click(future);
    expect(future.getAttribute("aria-pressed")).toBe("true");
    checkLabel(future, surfaceColors(getComputedStyle(future).backgroundColor, paper));
    expect(getComputedStyle(calendar.querySelector(".hint-home-checkin-calendar")!).gridTemplateColumns).toContain("minmax(44px");
  });

  it("keeps the original Today inks legible after compositing on the sky", () => {
    const { container } = render(<div className="hint-home-page">
      <div className="hint-home-content">
        <h2 className="hint-home-card-title"><em>waiting.</em></h2>
        <p className="hint-home-card-copy" /><p className="hint-home-eyebrow" />
        <p className="hint-home-theme-copy" /><span className="hint-home-score-label" />
        <span className="hint-home-energy-total" /><button className="hint-home-details-link" />
        <div className="hint-home-checkin">
          <button className="hint-home-checkin-label" />
          <button className="hint-home-checkin-trail" />
          <button className="hint-home-checkin-action" />
        </div>
      </div>
    </div>);
    const sky = rgb(theme === "dark" ? "#554775" : "#eee5ef");
    const get = (name: string) => container.querySelector(".hint-home-" + name)!;
    checkLabel(get("card-title em"), [sky], 3);
    for (const name of ["eyebrow", "card-copy", "theme-copy", "score-label", "energy-total", "details-link"]) {
      checkLabel(get(name), [sky]);
    }
    const bar = surfaceColors(getComputedStyle(get("checkin")).backgroundImage, [sky]);
    expect(bar).toHaveLength(2);
    checkLabel(get("checkin-label"), bar);
    checkLabel(get("checkin-trail"), bar);
    const action = get("checkin-action");
    checkLabel(action, surfaceColors(getComputedStyle(action).backgroundColor, bar));
  });

  it("keeps settings and all five language options tappable, including tablet widths", () => {
    render(<LanguageProvider><div className="me-page"><SettingsList /></div></LanguageProvider>);
    checkTargets(document);
    fireEvent.click(screen.getByTestId("button-language-toggle"));
    const menu = screen.getByRole("listbox");
    expect(menu.querySelectorAll("button")).toHaveLength(5);
    checkTargets(menu);
    for (const option of menu.querySelectorAll("button")) expect(option.className).not.toContain("md:h-9");
  });

  it("keeps the Profile gear outside the companion and preserves the wheel's own bounds", () => {
    const { container } = render(<div className="me-page">
      <header className="me-heading me-sky-bar">
        <span data-hint-guide-reserve /><a className="me-gear" href="/app/profile/settings" />
      </header>
      <div className="hint-guide-corner" />
    </div>);
    const gear = getComputedStyle(container.querySelector(".me-gear")!);
    const companion = getComputedStyle(container.querySelector(".hint-guide-corner")!);
    expect(parseFloat(gear.right)).toBeGreaterThanOrEqual(parseFloat(companion.width));
    for (const size of [PICK_WHEEL_CARD_W, PICK_WHEEL_CARD_H, PICK_WHEEL_CARD_W_ZOOM, PICK_WHEEL_CARD_H_ZOOM]) {
      expect(size).toBeGreaterThanOrEqual(44);
    }
  });

  it("covers short labels, retry actions, fields, switches, links and menu items", () => {
    const { container } = render(<>
      <div className="hint-home-content"><a href="/app/tarot" className="hint-home-space" /><button className="hint-home-reveal" /></div>
      <div className="hint-ask"><button>Retry</button><summary>Past</summary><textarea /></div>
      <div className="hint-tarot-room"><button /><input /><select /></div>
      <div className="tarot-reading-theme"><button /><textarea /></div>
      <div className="tarot-reading-menu"><div role="menuitem" /></div>
      <div className="hr-page"><button className="hr-filter" /><a href="/app" className="hr-open-link" /></div>
      <div className="me-page"><button className="me-switch" /><summary /><label><input type="checkbox" /></label></div>
      <div className="me-portrait-menu"><div role="menuitem" /></div>
    </>);
    checkTargets(container);
    const tab = render(<a className="hint-dock-tab"><span className="hint-dock-label" /></a>).container;
    expect(parseFloat(getComputedStyle(tab.querySelector("a")!).minHeight)).toBeGreaterThanOrEqual(44);
    expect(parseFloat(getComputedStyle(tab.querySelector("span")!).minWidth)).toBeGreaterThanOrEqual(44);
  });

  it("keeps text and placeholders legible on the sky and glass", () => {
    const { container } = render(<>
      <div className="hint-home-content">
        <a className="hint-home-space"><span className="hint-home-space-description" /></a>
        <button className="hint-home-reveal" disabled />
        <p className="hint-home-sync-status" />
      </div>
      <div className="hint-ask" /><div className="hr-page" /><div className="me-page" />
    </>);
    const style = (name: string) => getComputedStyle(container.querySelector(name)!);
    // Bound the sky's lilac corner and a second layer of translucent glass.
    const sky = rgb(theme === "dark" ? "#554775" : "#eee5ef");
    const glass = over(rgb("#ffffff"), sky, .12);
    const homeStyle = style(".hint-home-content");
    for (const name of ["body", "muted", "faint", "accent", "warm", "chip-text"]) {
      checkContrast(token(homeStyle, "--hint-home-" + name), [sky, glass]);
    }
    checkContrast(token(homeStyle, "--hint-home-score"), [sky], 3);
    checkLabel(container.querySelector(".hint-home-space-description")!, [glass]);
    checkLabel(container.querySelector(".hint-home-sync-status")!, [sky]);
    const reveal = container.querySelector(".hint-home-reveal")!;
    checkLabel(reveal, surfaceColors(getComputedStyle(reveal).backgroundImage, [sky]));
    for (const name of ["ritual-body", "ritual-muted", "ritual-strong", "chat-placeholder"]) {
      checkContrast(token(style(".hint-ask"), "--hint-" + name), [sky, glass]);
    }
    for (const name of ["--hint-muted", "--hint-faint", "--hr-accent", "--hr-gold", "--hr-blue"]) {
      checkContrast(token(style(".hr-page"), name), [sky, glass]);
    }
    for (const name of ["ink", "muted", "accent", "danger"]) {
      checkContrast(token(style(".me-page"), "--me-" + name), [sky, glass]);
    }
  });

  it("checks each action gradient, including the translucent count on a selected History filter", () => {
    for (const scope of ["hr-page", "me-page", "hint-home-content"]) {
      const { container } = render(<div className={scope} />);
      const style = getComputedStyle(container.firstElementChild!);
      const today = scope === "hint-home-content";
      const ink = token(style, today ? "--hint-home-cta-text" : "--hint-special-action-text");
      const fill = token(style, today ? "--hint-home-cta-bg" : "--hint-special-action-bg");
      const stops = fill.match(/#[\da-f]{6}/gi)!.map(rgb);
      expect(stops.length).toBeGreaterThan(1);
      for (let i = 1; i < stops.length; i++) {
        const segment = Array.from({ length: 101 }, (_, step) => over(stops[i]!, stops[i - 1]!, step / 100));
        checkContrast(ink, segment);
        if (scope === "hr-page") {
          const tint = parseFloat(token(style, "--hr-count-tint")) / 100;
          checkContrast(ink, segment.map(bg => over(rgb(ink), bg, tint)));
        }
      }
    }
  });

  it("checks room, reading and voice labels at every Tarot background stop", () => {
    const { container } = render(<div className="hint-tarot-room tarot-reading-theme" />);
    const style = getComputedStyle(container.firstElementChild!);
    const surfaces = ROOM_BACKGROUNDS.flatMap(({ id }) =>
      token(style, `--tarot-room-${id}-surface`).match(/#[\da-f]{6}/gi)!.map(rgb));
    for (const surface of ["--room-panel", "--reading-answer", "--reading-control", "--reading-bubble"]) {
      surfaces.push(rgb(token(style, surface)));
    }
    for (const name of ["--room-ink", "--room-body", "--room-muted", "--reading-ink", "--reading-body", "--reading-muted", "--reading-accent", "--reading-error"]) {
      checkContrast(token(style, name), surfaces);
    }
  });
});
