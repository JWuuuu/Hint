import { fitFigure, type Figure } from "./Constellation";

/** A box on the page, in px from the Profile sky's top left corner. */
export type Region = { left: number; top: number; width: number; height: number };
export type SignStar = { x: number; y: number; r: number };
export type PlacedSign = { stars: SignStar[]; lines: Figure["lines"]; turned: boolean };

/** Upright first; a quarter turn either way when the column is much taller than the sign is wide. */
const TURNS = [0, Math.PI / 2, -Math.PI / 2] as const;
/** For `stand`: every turn in 3° steps, so the sign's longest reach runs the way the region does. */
const ALL_TURNS = Array.from({ length: 60 }, (_, step) => (step * 3 * Math.PI) / 180);
/** A quarter turn is only taken when it draws the sign at least this much larger. */
const TURN_GAIN = 1.35;

/**
 * Places the person's constellation in a region of the page, as large as the
 * region allows, keeping its real shape. `pad` keeps each star's glow inside
 * the region as well.
 */
export function placeSign(figure: Figure, region: Region, { pad = 9, align = "centre", size = [1.3, 1.9, 4.2], turn = true }: {
  pad?: number;
  /**
   * `true`: a quarter turn when it draws the sign much larger. `false`: standing the way the reference charts
   * show it. `stand`: whatever turn draws it largest, so a tall region holds a tall sign.
   */
  turn?: boolean | "stand";
  /** `bottom-left` sets the sign down in the region's lower left corner; `left` against its left edge, centred top to bottom. */
  align?: "centre" | "bottom-left" | "left";
  /** How a figure radius becomes px: factor, smallest, largest. */
  size?: readonly [factor: number, min: number, max: number];
} = {}): PlacedSign | null {
  if (!figure.stars.length || region.width <= pad * 2 + 4 || region.height <= pad * 2 + 4) return null;
  const angles = turn === "stand" ? ALL_TURNS : turn ? TURNS : TURNS.slice(0, 1);
  const fits = angles.map(angle => fitFigure(figure, region.width, region.height, pad, angle));
  const upright = fits[0]!;
  const largest = fits.reduce((best, fit) => (fit.scale > best.scale + 1e-9 ? fit : best));
  const chosen = turn === "stand" || largest.scale >= upright.scale * TURN_GAIN ? largest : upright;
  let [dx, dy] = [0, 0];
  if (align === "bottom-left" || align === "left") dx = pad - Math.min(...chosen.stars.map(star => star[0]));
  if (align === "bottom-left") dy = region.height - pad - Math.max(...chosen.stars.map(star => star[1]));
  const [factor, min, max] = size;
  return {
    turned: chosen !== upright,
    lines: figure.lines,
    stars: chosen.stars.map(([x, y, r]) => ({ x: region.left + x + dx, y: region.top + y + dy, r: Math.min(max, Math.max(min, r * factor)) })),
  };
}

/** Every turn in 3° steps, all the way round: a sign upside down may clear the words where upright it would not. */
const ROUND = Array.from({ length: 120 }, (_, step) => (step * 3 * Math.PI) / 180);
/** Sizes tried at each turn, as a share of what fits at that turn. Smaller is only taken when it lights clearly more of the sign. */
const SIZES = [1, 0.86, 0.72] as const;
/** Never drawn smaller than this share of the largest the page could hold at any turn. */
const SMALLEST = 0.6;
/** How strongly a larger drawing is preferred (the power its size is raised to in the score). */
const SIZE_WEIGHT = 0.85;
/**
 * How much of the score a sign gives up when its weight is on the far side from `side`. A preference, not a rule:
 * the sign may span the whole page, with more of it on the preferred side.
 */
const LEFT_LEAN = 0.3;
/** A star's radius is at most this share of the way to its nearest neighbour, so two glints (5 radii wide) never overlap. */
const NEIGHBOUR_SHARE = 0.2;
const SMALLEST_STAR = 1.2;
const ANCHORS = [-1, 0, 1] as const;

/**
 * Places the sign where the most of it can shine on this page. Every phone, language and name leaves different
 * room around the words, so the turn, the size and the spot are chosen by trying them: each is scored by how much
 * of the sign (brighter stars count more) is lit, with a lean toward larger. `lit` answers, for a star at x, y with
 * a drawn radius of r px, how freely it may shine there: 1 in open sky, 0 over words.
 */
export function placeSignClear(figure: Figure, region: Region, lit: (x: number, y: number, r: number) => number, { pad = 9, size = [1.3, 1.9, 4.2], side = "any" }: {
  pad?: number;
  size?: readonly [factor: number, min: number, max: number];
  /**
   * Which side of the page the sign leans to. The sky gives no rule for this (only the shape and its handedness are
   * fixed), so it is a design choice: `left` prefers the sign's weight left of the middle, but gives way when the
   * other side lets the sign be drawn clearly larger or lights clearly more of it.
   */
  side?: "any" | "left";
} = {}): (PlacedSign & { lit: number }) | null {
  if (!figure.stars.length || region.width <= pad * 2 + 4 || region.height <= pad * 2 + 4) return null;
  const [factor, min, max] = size;
  const wanted = figure.stars.map(star => Math.min(max, Math.max(min, star[2] * factor)));
  // How near each star's nearest neighbour is, in figure units: a star is never drawn so large that its rays reach it.
  const nearest = figure.stars.map(([x, y], index) => Math.min(...figure.stars.flatMap(([ox, oy], other) => (other === index ? [] : [Math.hypot(x - ox, y - oy)]))));
  const [cx, cy] = [region.width / 2, region.height / 2];
  let best: { score: number; lit: number; turn: number; stars: SignStar[] } | null = null;
  const fits = ROUND.map(turn => ({ turn, ...fitFigure(figure, region.width, region.height, pad, turn) }));
  const largest = Math.max(...fits.map(fit => fit.scale));
  for (const { turn, scale, stars: fit } of fits) {
    for (const share of SIZES) {
      const drawn = (scale * share) / largest;
      if (drawn < SMALLEST) continue;
      const radii = wanted.map((r, index) => Math.max(SMALLEST_STAR, Math.min(r, nearest[index]! * scale * share * NEIGHBOUR_SHARE)));
      const weight = radii.reduce((sum, r) => sum + r, 0);
      const scaled = fit.map(([x, y]) => [cx + (x - cx) * share, cy + (y - cy) * share] as const);
      const xs = scaled.map(star => star[0]), ys = scaled.map(star => star[1]);
      const slackX = Math.max(0, Math.min(...xs) - pad), slackY = Math.max(0, Math.min(...ys) - pad);
      for (const ax of ANCHORS) for (const ay of ANCHORS) {
        if ((ax && slackX < 1) || (ay && slackY < 1)) continue;
        const stars = scaled.map(([x, y], index) => ({ x: region.left + x + ax * slackX, y: region.top + y + ay * slackY, r: radii[index]! }));
        const shining = stars.reduce((sum, star) => sum + star.r * lit(star.x, star.y, star.r), 0) / weight;
        // How far the sign's weight sits left of the middle: 1 at the left edge, 0 in the middle. Full marks from 15%.
        const leftness = 1 - (stars.reduce((sum, star) => sum + star.r * star.x, 0) / weight - region.left) / (region.width / 2);
        const lean = side === "left" ? 1 - LEFT_LEAN + LEFT_LEAN * Math.min(1, Math.max(0, (leftness + .15) / .3)) : 1;
        // Size counts nearly as much as light: a crowded sign drawn small reads as a knot, not a figure.
        const score = shining * Math.pow(drawn, SIZE_WEIGHT) * lean;
        if (!best || score > best.score + 1e-9) best = { score, lit: shining, turn, stars };
      }
    }
  }
  return best && { stars: best.stars, lines: figure.lines, turned: best.turn !== 0, lit: best.lit };
}

/** One line of the sign as it is traced: drawn from `from` to `to`, starting `at` ms in and taking `draw` ms. */
export type TracedLine = { from: number; to: number; at: number; draw: number };
/** `reach[i]` is when the light arrives at star i, in ms; `total` is when the last line is finished. */
export type SignTrace = { lines: TracedLine[]; reach: number[]; total: number };

/**
 * The order the sign joins in: light leaves one end star and runs along the figure at one steady pace, star to
 * star, splitting where the figure branches, until every line is drawn. Returned per line (same order as `lines`)
 * so each can be drawn from the star the light has already reached. The whole trace takes `total` ms.
 */
export function traceSign(stars: readonly SignStar[], lines: Figure["lines"], total = 2400): SignTrace {
  const length = (a: number, b: number) => Math.hypot(stars[a]!.x - stars[b]!.x, stars[a]!.y - stars[b]!.y);
  const joined = stars.map((_, star) => lines.flatMap(([a, b]) => (a === star ? [b] : b === star ? [a] : [])));
  const reach = stars.map(() => Infinity);
  let finished = 0;
  for (;;) {
    // Start at an end of the figure, the topmost one; a part not joined to the rest starts when the last is done.
    const waiting = stars.map((_, star) => star).filter(star => reach[star] === Infinity && joined[star]!.length);
    if (!waiting.length) break;
    const ends = waiting.filter(star => joined[star]!.length === 1);
    const start = (ends.length ? ends : waiting).reduce((top, star) => (stars[star]!.y < stars[top]!.y ? star : top));
    reach[start] = finished;
    const open = new Set([start]);
    while (open.size) {
      const next = [...open].reduce((soonest, star) => (reach[star]! < reach[soonest]! ? star : soonest));
      open.delete(next);
      for (const other of joined[next]!) {
        const arrives = reach[next]! + length(next, other);
        if (arrives < reach[other]!) { reach[other] = arrives; open.add(other); }
      }
    }
    for (const [a, b] of lines) if (reach[a]! < Infinity && reach[b]! < Infinity) finished = Math.max(finished, Math.min(reach[a]!, reach[b]!) + length(a, b));
  }
  const pace = finished > 0 ? total / finished : 0;
  return {
    total,
    reach: reach.map(time => (time === Infinity ? 0 : time * pace)),
    lines: lines.map(([a, b]) => {
      const [from, to] = reach[a]! <= reach[b]! ? [a, b] : [b, a];
      return { from, to, at: reach[from]! * pace, draw: Math.max(1, length(a, b) * pace) };
    }),
  };
}

/** How far apart the sign's stars are drawn: the middle value of each star's distance to its nearest neighbour, in px. */
export function starSpacing(stars: readonly SignStar[]): number {
  if (stars.length < 2) return Infinity;
  const nearest = stars.map((a, index) => Math.min(...stars.flatMap((b, other) => (other === index ? [] : [Math.hypot(a.x - b.x, a.y - b.y)])))).sort((a, b) => a - b);
  return nearest[Math.floor(nearest.length / 2)]!;
}
