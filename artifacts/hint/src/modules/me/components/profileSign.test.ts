import { describe, expect, it } from "vitest";
import { SIMPLE_FIGURES, UNWRITTEN, ZODIAC_FIGURES, fitFigure } from "./Constellation";
import { placeSign, placeSignClear, starSpacing, traceSign } from "./profileSign";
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

  // A phone page: the portrait, name and places take the middle; the sky around them is open.
  const PAGE = { left: 2, top: 4, width: 436, height: 800 };
  const WORDS = [{ left: 150, top: 60, right: 290, bottom: 190 }, { left: 70, top: 200, right: 370, bottom: 330 }, { left: 120, top: 380, right: 400, bottom: 560 }];
  const inWords = (x: number, y: number, r: number) => WORDS.some(w => x > w.left - r && x < w.right + r && y > w.top - r && y < w.bottom + r);
  const lit = (x: number, y: number, r: number) => (inWords(x, y, r * 2.6 + 10) ? 0 : 1);
  const share = (stars: readonly { x: number; y: number; r: number }[]) =>
    stars.reduce((sum, star) => sum + star.r * lit(star.x, star.y, star.r), 0) / stars.reduce((sum, star) => sum + star.r, 0);

  it.each(signs)("finds the spot on the page where the most of %s can shine", sign => {
    const figure = ZODIAC_FIGURES[sign];
    const plain = placeSign(figure, PAGE, { pad: 14, size: [1.7, 2.4, 6], turn: "stand" })!;
    const chosen = placeSignClear(figure, PAGE, lit, { pad: 14, size: [1.7, 2.4, 6] })!;
    // Never worse than simply drawing it as large as possible, and what it reports is what is drawn.
    expect(chosen.lit).toBeGreaterThanOrEqual(share(plain.stars) - 1e-9);
    expect(chosen.lit).toBeCloseTo(share(chosen.stars), 9);
    // Still on the page, and still the real shape.
    for (const star of chosen.stars) {
      expect(star.x).toBeGreaterThanOrEqual(PAGE.left + 14 - 1e-6); expect(star.x).toBeLessThanOrEqual(PAGE.left + PAGE.width - 14 + 1e-6);
      expect(star.y).toBeGreaterThanOrEqual(PAGE.top + 14 - 1e-6); expect(star.y).toBeLessThanOrEqual(PAGE.top + PAGE.height - 14 + 1e-6);
    }
    const source = distances(figure.stars.map(([x, y]) => ({ x, y }))), drawn = distances(chosen.stars);
    const ratio = drawn[0]! / source[0]!;
    drawn.forEach((d, i) => expect(d / source[i]!).toBeCloseTo(ratio, 6));
  });

  it.each(signs)("leans %s to the left when asked, without giving up much of the sign for it", sign => {
    const figure = ZODIAC_FIGURES[sign];
    const weightedMiddle = (stars: readonly { x: number; r: number }[]) => stars.reduce((sum, star) => sum + star.r * star.x, 0) / stars.reduce((sum, star) => sum + star.r, 0);
    // In open sky nothing is lost by it, so the sign sits no further right than it would otherwise.
    const openAny = placeSignClear(figure, PAGE, () => 1, { pad: 14, size: [1.7, 2.4, 6] })!;
    const openLeft = placeSignClear(figure, PAGE, () => 1, { pad: 14, size: [1.7, 2.4, 6], side: "left" })!;
    expect(weightedMiddle(openLeft.stars)).toBeLessThanOrEqual(weightedMiddle(openAny.stars) + 1e-6);
    // Among words it is a preference only: at most a fifth of the sign's light or size is given up for the side.
    const anywhere = placeSignClear(figure, PAGE, lit, { pad: 14, size: [1.7, 2.4, 6] })!;
    const left = placeSignClear(figure, PAGE, lit, { pad: 14, size: [1.7, 2.4, 6], side: "left" })!;
    const reach = (stars: readonly { x: number; y: number }[]) => Math.max(...distances(stars));
    expect(left.lit * Math.pow(reach(left.stars), .85)).toBeGreaterThanOrEqual(anywhere.lit * Math.pow(reach(anywhere.stars), .85) * .8);
  });

  it.each(signs)("draws no two stars of %s into each other, however close they are", sign => {
    const placed = placeSignClear(ZODIAC_FIGURES[sign], PAGE, lit, { pad: 14, size: [1.7, 2.4, 6], side: "left" })!;
    placed.stars.forEach((a, i) => placed.stars.slice(i + 1).forEach(b => {
      // A glint is 5 radii wide; two neighbours may touch at their tips but not cross, unless both are already at the smallest size.
      if (a.r > 1.2 || b.r > 1.2) expect(2.5 * (a.r + b.r)).toBeLessThanOrEqual(Math.hypot(a.x - b.x, a.y - b.y) + 2.5 * 1.2 + 1e-6);
    }));
  });

  it("keeps the sign as large as it can when the sky is open, and at least 60% of that when words crowd it", () => {
    const open = placeSignClear(ZODIAC_FIGURES.virgo, PAGE, () => 1, { pad: 14 })!;
    const plain = placeSign(ZODIAC_FIGURES.virgo, PAGE, { pad: 14, turn: "stand" })!;
    expect(Math.max(...distances(open.stars))).toBeCloseTo(Math.max(...distances(plain.stars)), 6);
    const crowded = placeSignClear(ZODIAC_FIGURES.virgo, PAGE, lit, { pad: 14 })!;
    expect(Math.max(...distances(crowded.stars))).toBeGreaterThanOrEqual(Math.max(...distances(plain.stars)) * .6 - 1e-6);
  });

  it.each(signs)("traces %s from one end star, line after line, until the whole sign is joined", sign => {
    const figure = ZODIAC_FIGURES[sign];
    const placed = placeSign(figure, PAGE, { pad: 14, turn: "stand" })!;
    const trace = traceSign(placed.stars, placed.lines, 2400);
    expect(trace.lines).toHaveLength(figure.lines.length);
    // The light starts at one star, at once, and every line is drawn from a star it has already reached.
    expect(Math.min(...trace.lines.map(line => line.at))).toBe(0);
    trace.lines.forEach((line, index) => {
      expect([...figure.lines[index]!].sort()).toEqual([line.from, line.to].sort());
      expect(line.at).toBeCloseTo(trace.reach[line.from]!, 6);
      expect(line.at + line.draw).toBeGreaterThanOrEqual(trace.reach[line.to]! - 1e-6);
      // One steady pace: a line twice as long takes twice as long.
      const px = Math.hypot(placed.stars[line.from]!.x - placed.stars[line.to]!.x, placed.stars[line.from]!.y - placed.stars[line.to]!.y);
      expect(line.draw / px).toBeCloseTo(trace.lines[0]!.draw / Math.hypot(placed.stars[trace.lines[0]!.from]!.x - placed.stars[trace.lines[0]!.to]!.x, placed.stars[trace.lines[0]!.from]!.y - placed.stars[trace.lines[0]!.to]!.y), 6);
    });
    // It is finished in the time asked for, and it began at an end of the figure (a closed ring like Capricorn has none).
    expect(Math.max(...trace.lines.map(line => line.at + line.draw))).toBeCloseTo(2400, 6);
    const degree = (star: number) => figure.lines.filter(([a, b]) => a === star || b === star).length;
    const hasEnd = figure.stars.some((_, star) => degree(star) === 1);
    expect(degree(trace.reach.indexOf(0))).toBe(hasEnd ? 1 : 2);
  });

  it("measures how far apart a sign's stars are drawn", () => {
    expect(starSpacing([{ x: 0, y: 0, r: 2 }, { x: 10, y: 0, r: 2 }, { x: 40, y: 0, r: 2 }])).toBe(10);
    expect(starSpacing([{ x: 0, y: 0, r: 2 }])).toBe(Infinity);
  });

  it("has a simpler Sagittarius that is roomier than the full one on a small page and joins into one figure", () => {
    const simple = SIMPLE_FIGURES.sagittarius!;
    expect(simple.stars).toHaveLength(8);
    for (const [a, b] of simple.lines) { expect(simple.stars[a]).toBeDefined(); expect(simple.stars[b]).toBeDefined(); }
    const small = { left: 2, top: 4, width: 371, height: 470 };
    const full = placeSignClear(ZODIAC_FIGURES.sagittarius, small, lit, { pad: 14, size: [1.7, 2.4, 6], side: "left" })!;
    const drawn = placeSignClear(simple, small, lit, { pad: 14, size: [1.7, 2.4, 6], side: "left" })!;
    expect(starSpacing(drawn.stars)).toBeGreaterThan(starSpacing(full.stars) * 2);
    // Every star is on a line, and the light reaches all of them in one run.
    const trace = traceSign(drawn.stars, drawn.lines, 2400);
    expect(new Set(trace.lines.flatMap(line => [line.from, line.to])).size).toBe(8);
    expect(Math.max(...trace.reach)).toBeLessThanOrEqual(2400);
  });
});
