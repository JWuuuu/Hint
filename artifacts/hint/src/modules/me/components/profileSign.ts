import { fitFigure, type Figure } from "./Constellation";

/** A box on the page, in px from the Profile sky's top left corner. */
export type Region = { left: number; top: number; width: number; height: number };
export type SignStar = { x: number; y: number; r: number };
export type PlacedSign = { stars: SignStar[]; lines: Figure["lines"]; turned: boolean };

/** Upright first; a quarter turn either way when the column is much taller than the sign is wide. */
const TURNS = [0, Math.PI / 2, -Math.PI / 2] as const;
/** A quarter turn is only taken when it draws the sign at least this much larger. */
const TURN_GAIN = 1.35;

/**
 * Places the person's constellation in a region of the page, as large as the
 * region allows, keeping its real shape. `pad` keeps each star's glow inside
 * the region as well.
 */
export function placeSign(figure: Figure, region: Region, { pad = 9, align = "centre", size = [1.3, 1.9, 4.2], turn = true }: {
  pad?: number;
  /** Whether a quarter turn may be taken; off keeps the sign standing the way the reference charts show it. */
  turn?: boolean;
  /** `bottom-left` sets the sign down in the region's lower left corner when it is narrower or shorter than the region. */
  align?: "centre" | "bottom-left";
  /** How a figure radius becomes px: factor, smallest, largest. */
  size?: readonly [factor: number, min: number, max: number];
} = {}): PlacedSign | null {
  if (!figure.stars.length || region.width <= pad * 2 + 4 || region.height <= pad * 2 + 4) return null;
  const fits = (turn ? TURNS : TURNS.slice(0, 1)).map(angle => fitFigure(figure, region.width, region.height, pad, angle));
  const upright = fits[0]!;
  const largest = fits.reduce((best, fit) => (fit.scale > best.scale ? fit : best));
  const chosen = largest.scale >= upright.scale * TURN_GAIN ? largest : upright;
  let [dx, dy] = [0, 0];
  if (align === "bottom-left") {
    dx = pad - Math.min(...chosen.stars.map(star => star[0]));
    dy = region.height - pad - Math.max(...chosen.stars.map(star => star[1]));
  }
  const [factor, min, max] = size;
  return {
    turned: chosen !== upright,
    lines: figure.lines,
    stars: chosen.stars.map(([x, y, r]) => ({ x: region.left + x + dx, y: region.top + y + dy, r: Math.min(max, Math.max(min, r * factor)) })),
  };
}
