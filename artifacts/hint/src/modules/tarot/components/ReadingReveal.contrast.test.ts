import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { ROOM_BACKGROUNDS } from "../logic/roomBackgrounds";

const css = readFileSync(new URL("./reading-reveal.css", import.meta.url), "utf8");
const rules = [...css.matchAll(/([^{}]+)\{([^{}]+)\}/g)].map(([, selector, body]) => ({
  selector: selector!.replace(/\/\*[\s\S]*?\*\//g, "").trim(),
  colors: Object.fromEntries([...body!.matchAll(/--room-([\w-]+):\s*(#[\da-f]{6})/g)].map(([, key, value]) => [key, value!])),
}));

function rgb(hex: string) {
  return [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16) / 255);
}

function luminance(channels: number[]) {
  const linear = channels.map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return linear[0]! * 0.2126 + linear[1]! * 0.7152 + linear[2]! * 0.0722;
}

function contrast(a: number[], b: number[]) {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

function mix(first: number[], second: number[], fraction: number) {
  return first.map((channel, index) => channel * fraction + second[index]! * (1 - fraction));
}

const roomCss = readFileSync(new URL("./tarot-room-theme.css", import.meta.url), "utf8");
const readingCss = readFileSync(new URL("./tarot-reading-layout.css", import.meta.url), "utf8");
const rooms = ROOM_BACKGROUNDS.flatMap(({ id }) => ["bright", "dark"].map(theme => ({ id, theme })));

it.each(rooms)("keeps $theme $id controls legible from card choice through the reading", ({ id, theme }) => {
  const dark = theme === "dark";
  const prefix = dark ? '[data-hint-theme="dark"] ' : "";
  const selector = `${prefix}[data-tarot-room="${id}"]`;
  const matches = rules.filter(rule => rule.selector === selector);
  expect(matches).toHaveLength(1);
  const palette = matches[0]!.colors;
  const ink = rgb(palette["on-accent"]!);
  const accent = rgb(palette.accent!);
  const start = rgb(palette["accent-soft"]!);
  const end = rgb(palette["accent-end"]!);
  const panel = dark ? mix(start, rgb("#10121c"), 0.38) : mix(start, rgb("#ffffff"), 0.31);
  const control = mix(start, panel, 0.38);
  const track = mix(accent, panel, 0.17);
  const room = roomCss.split(prefix + ".tarot-room-surface {")[1]!.split("}")[0]!;
  const stops = room.split(`--tarot-room-${id}-surface:`)[1]!.split(";")[0]!.match(/#[\da-f]{6}/g)!.map(rgb);

  expect(contrast(accent, track)).toBeGreaterThanOrEqual(3);
  expect(contrast(ink, track)).toBeGreaterThanOrEqual(4.5);
  for (const background of [...stops, panel, control, start]) {
    for (const label of [ink, accent, mix(ink, accent, 0.70), mix(ink, accent, 0.42)]) {
      expect(contrast(label, background)).toBeGreaterThanOrEqual(4.5);
    }
  }
  for (let step = 0; step <= 100; step++) {
    expect(contrast(ink, mix(start, end, step / 100))).toBeGreaterThanOrEqual(4.5);
  }
});

it("uses the room tokens for the progress line, reading and minimum touch size", () => {
  expect(css).toContain(".tarot-review-track { background: var(--room-track)");
  expect(css).toMatch(/\.tarot-review-fill\s*\{\s*background: var\(--room-accent\)/);
  expect(css).toContain("linear-gradient(110deg, var(--room-accent-soft), var(--room-accent-end))");
  expect(css).toMatch(/\[data-tarot-room\] :where\(button, a, select, textarea, input, \[role="menuitem"\]\)\s*\{\s*min-width: 44px;\s*min-height: 44px;/);
  expect(readingCss).toContain("--reading-accent: var(--room-accent)");
  expect(readingCss).toContain("--reading-answer: var(--room-panel)");
});

it.each(rooms)(
  "keeps the room and reading labels legible against every $theme $id color stop",
  ({ id, theme }) => {
    const prefix = theme === "dark" ? '[data-hint-theme="dark"] ' : "";
    const room = roomCss.split(prefix + ".tarot-room-surface {")[1]!.split("}")[0]!;
    const reading = readingCss.split(prefix + ".tarot-reading-theme {")[1]!.split("}")[0]!;
    const surface = room.split(`--tarot-room-${id}-surface:`)[1]!.split(";")[0]!;
    const stops = surface.match(/#[\da-f]{6}/g)!;
    const labels = [...(room + reading).matchAll(/--(?:room|reading)-(?:ink|body|muted):\s*(#[\da-f]{6})/g)];
    expect(stops.length).toBeGreaterThan(1);
    expect(labels).toHaveLength(6);
    for (const [, color] of labels) {
      const ink = luminance(rgb(color!));
      for (const stop of stops) {
        const background = luminance(rgb(stop));
        expect((Math.max(ink, background) + 0.05) / (Math.min(ink, background) + 0.05)).toBeGreaterThanOrEqual(4.5);
      }
    }
  },
);
