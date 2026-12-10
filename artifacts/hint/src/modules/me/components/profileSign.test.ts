import { describe, expect, it } from "vitest";
import { UNWRITTEN, ZODIAC_FIGURES, fitFigure } from "./Constellation";
import { placeSign } from "./profileSign";
import type { ZodiacSign } from "../../../types/astrology";

const COLUMN = { left: 10, top: 380, width: 96, height: 250 };
const signs = Object.keys(ZODIAC_FIGURES) as ZodiacSign[];
const distances = (stars: readonly { x: number; y: number }[]) =>
  stars.flatMap((a, i) => stars.slice(i + 1).map(b => Math.hypot(a.x - b.x, a.y - b.y)));

describe("placing the sign on Profile", () => {
  it.each(signs)("keeps every %s star and its glow inside the column beside the words", sign => {
    const placed = placeSign(ZODIAC_FIGURES[sign], COLUMN)!;
    expect(placed.stars).toHaveLength(ZODIAC_FIGURES[sign].stars.length);
    for (const star of placed.stars) {
      expect(star.x - star.r * 2.1).toBeGreaterThanOrEqual(COLUMN.left);
      expect(star.x + star.r * 2.1).toBeLessThanOrEqual(COLUMN.left + COLUMN.width);
      expect(star.y - star.r * 2.1).toBeGreaterThanOrEqual(COLUMN.top);
      expect(star.y + star.r * 2.1).toBeLessThanOrEqual(COLUMN.top + COLUMN.height);
    }
  });

  it.each(signs)("draws %s with its real shape: one scale, no stretch, no mirror", sign => {
    const figure = ZODIAC_FIGURES[sign];
    const placed = placeSign(figure, COLUMN)!;
    // Every distance between two stars grows by the same factor as in the source figure.
    const source = distances(figure.stars.map(([x, y]) => ({ x, y })));
    const drawn = distances(placed.stars);
    const ratio = drawn[0]! / source[0]!;
    drawn.forEach((d, i) => expect(d / source[i]!).toBeCloseTo(ratio, 6));
    // A turn keeps handedness: the signed area of the first three stars that are not in line keeps its sign.
    const [a, b, c] = figure.stars, [p, q, r] = placed.stars;
    const area = (x1: number, y1: number, x2: number, y2: number, x3: number, y3: number) => (x2 - x1) * (y3 - y1) - (y2 - y1) * (x3 - x1);
    if (a && b && c && p && q && r && Math.abs(area(a[0], a[1], b[0], b[1], c[0], c[1])) > 1) {
      expect(Math.sign(area(p.x, p.y, q.x, q.y, r.x, r.y))).toBe(Math.sign(area(a[0], a[1], b[0], b[1], c[0], c[1])));
    }
  });

  it("stands Virgo upright in a tall column and turns a long, low sign like Aries", () => {
    expect(placeSign(ZODIAC_FIGURES.virgo, COLUMN)!.turned).toBe(false);
    expect(placeSign(ZODIAC_FIGURES.aries, COLUMN)!.turned).toBe(true);
  });

  it.each(signs)("sets %s large in the lower left of the page, standing as the reference charts show it", sign => {
    const page = { left: 4, top: 160, width: 432, height: 640 };
    const placed = placeSign(ZODIAC_FIGURES[sign], page, { pad: 16, align: "bottom-left", size: [1.7, 2.4, 6], turn: false })!;
    expect(placed.turned).toBe(false);
    const xs = placed.stars.map(star => star.x), ys = placed.stars.map(star => star.y);
    expect(Math.min(...xs)).toBeCloseTo(page.left + 16, 6);
    expect(Math.max(...ys)).toBeCloseTo(page.top + page.height - 16, 6);
    // Large: it spans the page's width or most of its height.
    expect(Math.max(Math.max(...xs) - Math.min(...xs), (Math.max(...ys) - Math.min(...ys)) * page.width / page.height)).toBeGreaterThan(page.width * .9);
  });

  it("places the unconnected stars when there is no birthday yet, and nothing when there is no room", () => {
    expect(placeSign(UNWRITTEN, COLUMN)!.lines).toHaveLength(0);
    expect(placeSign(ZODIAC_FIGURES.virgo, { ...COLUMN, width: 20 })).toBeNull();
  });

  it("fills a round portrait the same way for tall and wide signs", () => {
    const size = (sign: ZodiacSign) => {
      const stars = fitFigure(ZODIAC_FIGURES[sign], 120, 120, 16).stars;
      const xs = stars.map(s => s[0]), ys = stars.map(s => s[1]);
      return Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    };
    for (const sign of signs) expect(size(sign)).toBeCloseTo(88, 0);
  });
});
