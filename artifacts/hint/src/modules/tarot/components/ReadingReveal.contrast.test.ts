import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { BACKGROUND_STYLES } from "../../hold/useHoldFlow";

const css = readFileSync(new URL("./reading-reveal.css", import.meta.url), "utf8");
const rules = [...css.matchAll(/([^{}]+)\{([^{}]+)\}/g)].map(([, selector, body]) => ({
  selector: selector!.trim(),
  colors: Object.fromEntries([...body!.matchAll(/--review-(\w+):\s*(#[\da-f]{6})/g)].map(([, key, value]) => [key, value!])),
}));

function rgb(hex: string) {
  return [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16) / 255);
}

function luminance(channels: number[]) {
  const linear = channels.map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return linear[0]! * 0.2126 + linear[1]! * 0.7152 + linear[2]! * 0.0722;
}

it.each(BACKGROUND_STYLES.flatMap(({ id }) => ["bright", "dark"].map(theme => ({ id, theme }))))(
  "keeps the $id review button text above 4.5:1 throughout its $theme gradient",
  ({ id, theme }) => {
    const prefix = theme === "dark" ? '[data-hint-theme="dark"] ' : "";
    const selector = `${prefix}.tarot-review${id === "stars" ? "" : `[data-review-background="${id}"]`}`;
    const palette = rules.find(rule => rule.selector === selector)?.colors;
    expect(palette).toBeDefined();
    const ink = luminance(rgb(palette!.ink!));
    const start = rgb(palette!.start!);
    const end = rgb(palette!.end!);
    for (let step = 0; step <= 100; step++) {
      const background = luminance(start.map((value, channel) => value + (end[channel]! - value) * step / 100));
      const contrast = (Math.max(ink, background) + 0.05) / (Math.min(ink, background) + 0.05);
      expect(contrast).toBeGreaterThanOrEqual(4.5);
    }
  },
);
