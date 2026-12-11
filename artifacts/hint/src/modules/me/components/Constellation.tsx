import type { CSSProperties } from "react";
import type { ZodiacSign } from "../../../types/astrology";

/** A star at x, y in a 200 × 120 sky, with its drawn radius standing in for brightness. */
export type Star = readonly [x: number, y: number, r: number];
export type Figure = { stars: readonly Star[]; lines: readonly (readonly [number, number])[] };

/**
 * The twelve zodiac constellations from real star positions: the stick figures
 * and magnitudes in d3-celestial (BSD-3-Clause, (c) 2015 Olaf Frohn), each
 * turned to stand the way Jack's reference charts show it (never mirrored) and
 * fitted into a 200 x 120 box. A star's radius stands in for its brightness.
 * Rebuild with docs/zodiac-figures/build.py; do not move stars by hand.
 */
export const ZODIAC_FIGURES: Record<ZodiacSign, Figure> = {
  aries: {
    stars: [[14, 17, 1.4], [140, 56, 2.4], [180, 85, 2.0], [186, 103, 1.3]],
    lines: [[0, 1], [1, 2], [2, 3]],
  },
  taurus: {
    stars: [[50, 38, 1.8], [96, 55, 3.1], [101, 58, 1.6], [108, 58, 1.4], [105, 52, 1.3], [101, 47, 1.5], [60, 14, 2.6], [122, 68, 1.6], [148, 76, 1.4], [121, 88, 1.3], [150, 78, 1.4], [142, 106, 1.2]],
    lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [3, 7], [7, 8], [8, 9], [8, 10], [10, 11]],
  },
  gemini: {
    stars: [[172, 24, 1.6], [161, 30, 1.9], [123, 29, 1.8], [71, 14, 1.2], [34, 16, 2.7], [28, 47, 2.9], [44, 49, 1.2], [80, 72, 1.5], [107, 71, 1.2], [158, 78, 2.4], [158, 106, 1.6], [97, 105, 1.5]],
    lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10], [7, 11]],
  },
  cancer: {
    stars: [[77, 90, 1.2], [94, 63, 1.2], [97, 48, 1.2], [96, 14, 1.2], [123, 106, 1.5]],
    lines: [[0, 1], [1, 2], [2, 3], [1, 4]],
  },
  leo: {
    stars: [[142, 64, 2.8], [132, 49, 1.5], [117, 47, 2.4], [75, 70, 2.1], [58, 106, 2.3], [85, 86, 1.6], [111, 34, 1.5], [122, 14, 1.3], [132, 17, 1.8]],
    lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [2, 6], [6, 7], [7, 8]],
  },
  virgo: {
    stars: [[143, 14, 1.2], [148, 27, 1.4], [135, 43, 1.3], [124, 53, 2.0], [115, 71, 1.2], [115, 88, 3.0], [81, 96, 1.2], [66, 106, 1.3], [96, 34, 1.9], [110, 48, 1.6], [95, 69, 1.6], [78, 75, 1.2], [52, 91, 1.4]],
    lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [8, 9], [9, 3], [4, 10], [10, 11], [11, 12]],
  },
  libra: {
    stars: [[133, 62, 1.7], [114, 17, 2.0], [67, 14, 2.0], [70, 50, 1.3], [117, 99, 1.4], [121, 106, 1.4]],
    lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [1, 3]],
  },
  scorpio: {
    stars: [[140, 38, 1.9], [140, 25, 2.2], [136, 14, 2.1], [121, 36, 1.9], [114, 40, 3.0], [109, 46, 1.9], [99, 69, 2.2], [99, 83, 1.8], [98, 99, 1.4], [86, 104, 1.6], [69, 106, 2.5], [60, 97, 1.8], [63, 92, 2.2], [68, 84, 2.6]],
    lines: [[0, 1], [1, 2], [1, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10], [10, 11], [11, 12], [12, 13]],
  },
  sagittarius: {
    stars: [[132, 31, 1.7], [122, 34, 2.5], [106, 28, 2.0], [89, 30, 1.9], [76, 14, 1.3], [153, 81, 1.2], [138, 81, 1.2], [100, 60, 2.0], [92, 45, 1.7], [142, 103, 1.2], [117, 106, 1.2], [83, 102, 1.2], [79, 86, 1.2], [79, 76, 1.2], [82, 68, 1.2], [88, 52, 2.4], [111, 16, 1.8], [92, 62, 1.6], [71, 58, 1.3], [67, 62, 1.9], [59, 67, 1.2], [54, 70, 1.2], [47, 70, 1.2], [69, 51, 1.5], [75, 49, 1.2]],
    lines: [[0, 1], [1, 2], [2, 3], [3, 4], [5, 6], [6, 7], [7, 8], [8, 3], [9, 10], [10, 11], [11, 12], [12, 13], [13, 14], [14, 15], [15, 8], [8, 2], [2, 16], [16, 1], [1, 7], [7, 17], [17, 15], [15, 18], [18, 19], [19, 20], [20, 21], [21, 22], [18, 23], [23, 24], [24, 15]],
  },
  capricorn: {
    stars: [[159, 14, 1.2], [156, 28, 1.8], [149, 48, 1.2], [135, 95, 1.2], [130, 106, 1.2], [79, 92, 1.3], [41, 66, 1.9], [52, 66, 1.4], [76, 60, 1.2], [98, 56, 1.2]],
    lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 0]],
  },
  aquarius: {
    stars: [[78, 14, 1.3], [78, 18, 1.2], [76, 43, 1.9], [71, 66, 1.8], [76, 74, 1.3], [74, 79, 1.4], [76, 83, 1.2], [95, 87, 1.4], [104, 100, 1.2], [129, 85, 1.4], [101, 57, 1.2], [89, 67, 1.2], [70, 79, 1.2], [130, 94, 1.2], [129, 106, 1.2]],
    lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [2, 10], [3, 11], [5, 12], [13, 8], [8, 14]],
  },
  pisces: {
    stars: [[78, 99, 1.2], [66, 103, 1.2], [73, 104, 1.2], [85, 94, 1.2], [101, 100, 1.4], [117, 102, 1.2], [134, 106, 1.3], [131, 102, 1.2], [124, 97, 1.2], [120, 91, 1.2], [113, 84, 1.2], [110, 79, 1.2], [108, 72, 1.2], [98, 47, 1.2], [96, 36, 1.2], [92, 30, 1.2], [92, 25, 1.2], [95, 21, 1.4], [102, 24, 1.2], [104, 33, 1.2], [102, 37, 1.2], [90, 14, 1.2]],
    lines: [[0, 1], [1, 2], [2, 0], [0, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10], [10, 11], [11, 12], [12, 13], [13, 14], [14, 15], [15, 16], [16, 17], [17, 18], [18, 19], [19, 20], [20, 14], [17, 21]],
  },
};

/**
 * Simpler figures for signs too crowded to read when there is little room. Sagittarius has 25 stars; its eight
 * brightest make the Teapot, the shape most people find it by. Same source, turn and box as ZODIAC_FIGURES, from
 * the same build script.
 */
export const SIMPLE_FIGURES: Partial<Record<ZodiacSign, Figure>> = {
  sagittarius: {
    stars: [[110, 14, 1.8], [101, 36, 2.0], [132, 47, 2.5], [68, 42, 1.9], [75, 72, 1.7], [68, 86, 2.4], [76, 106, 1.6], [93, 101, 2.0]],
    lines: [[0, 1], [1, 2], [2, 0], [1, 3], [3, 4], [4, 1], [4, 5], [5, 6], [6, 7], [7, 4], [7, 2]],
  },
};

/** Before a birthday is known: a few unconnected stars, waiting to be joined. */
export const UNWRITTEN: Figure = {
  stars: [[40, 36, 1.6], [76, 70, 2], [104, 30, 1.4], [126, 84, 1.8], [158, 50, 1.6], [60, 98, 1.2], [180, 92, 1.2]],
  lines: [],
};

/** The first day of each sign, as month * 100 + day. */
const SIGN_STARTS = [120, 219, 321, 420, 521, 621, 723, 823, 923, 1023, 1122, 1222];

/**
 * The tropical Sun sign for a YYYY-MM-DD birth date. Returns null when the date
 * is incomplete, and on the two days around a sign change, where the Sun's move
 * depends on the year and the birth time: there the calculated chart decides,
 * so the page never shows a sign the chart might contradict.
 */
export function sunSignFromDate(birthDate?: string | null): ZodiacSign | null {
  const [year, month, day] = (birthDate ?? "").split("-").map(Number);
  if (!year || !month || !day) return null;
  const md = month * 100 + day;
  const dayBefore = (start: number) => {
    const date = new Date(Date.UTC(year, Math.floor(start / 100) - 1, (start % 100) - 1));
    return (date.getUTCMonth() + 1) * 100 + date.getUTCDate();
  };
  if (SIGN_STARTS.some(start => md === start || md === dayBefore(start))) return null;
  if (md >= 321 && md <= 419) return "aries";
  if (md >= 420 && md <= 520) return "taurus";
  if (md >= 521 && md <= 620) return "gemini";
  if (md >= 621 && md <= 722) return "cancer";
  if (md >= 723 && md <= 822) return "leo";
  if (md >= 823 && md <= 922) return "virgo";
  if (md >= 923 && md <= 1022) return "libra";
  if (md >= 1023 && md <= 1121) return "scorpio";
  if (md >= 1122 && md <= 1221) return "sagittarius";
  if (md >= 1222 || md <= 119) return "capricorn";
  if (md >= 120 && md <= 218) return "aquarius";
  return "pisces";
}

/**
 * Fits a figure into a width x height box with `pad` on every side, turned by
 * `turn` radians (clockwise on screen). The shape is kept: one scale for both
 * directions, never stretched or mirrored.
 */
export function fitFigure(figure: Figure, width: number, height: number, pad: number, turn = 0): { scale: number; stars: Star[] } {
  const cos = Math.cos(turn), sin = Math.sin(turn);
  const turned = figure.stars.map(([x, y, r]) => [x * cos - y * sin, x * sin + y * cos, r] as const);
  const xs = turned.map(star => star[0]), ys = turned.map(star => star[1]);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const scale = Math.min((width - 2 * pad) / Math.max(maxX - minX, 1e-6), (height - 2 * pad) / Math.max(maxY - minY, 1e-6));
  const [cx, cy] = [(minX + maxX) / 2, (minY + maxY) / 2];
  return { scale, stars: turned.map(([x, y, r]) => [width / 2 + (x - cx) * scale, height / 2 + (y - cy) * scale, r] as const) };
}

/**
 * The person's Sun constellation, drawn in gold. `wide` draws it in the 200 x
 * 120 letter box; `round` fills a square for the Profile portrait, so tall signs
 * like Virgo are as large as wide ones. With `reveal`, the lines draw
 * themselves in and the stars arrive one by one, once.
 */
export function Constellation({ sign, label, reveal, frame = "wide" }: { sign: ZodiacSign | null; label: string; reveal: boolean; frame?: "wide" | "round" }) {
  const figure = sign ? ZODIAC_FIGURES[sign] : UNWRITTEN;
  const round = frame === "round";
  const stars = round ? fitFigure(figure, 120, 120, 16).stars.map(([x, y, r]) => [x, y, Math.max(1.4, r)] as const) : figure.stars;
  return <svg className="me-constellation" viewBox={round ? "0 0 120 120" : "0 0 200 120"} role="img" aria-label={label} focusable="false"
    data-sign={sign ?? undefined} data-frame={frame} data-reveal={reveal || undefined}>
    {figure.lines.map(([from, to], index) => {
      const [x1, y1] = stars[from]!;
      const [x2, y2] = stars[to]!;
      return <line key={`${from}-${to}`} className="me-constellation-line" x1={x1} y1={y1} x2={x2} y2={y2}
        pathLength={1} style={{ "--i": index } as CSSProperties} />;
    })}
    {stars.map(([x, y, r], index) => <g key={index} className="me-constellation-star" style={{ "--i": index } as CSSProperties}>
      <circle className="me-constellation-glow" cx={x} cy={y} r={r * 2.6} />
      <circle cx={x} cy={y} r={r} />
    </g>)}
  </svg>;
}
