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
 * Places the person's constellation in the empty column beside the three
 * places, as large as the column allows. The column is kept clear of the
 * words, so the stars can twinkle without touching anything people read.
 * `pad` keeps each star's glow inside the column as well.
 */
export function placeSign(figure: Figure, region: Region, pad = 9): PlacedSign | null {
  if (!figure.stars.length || region.width <= pad * 2 + 4 || region.height <= pad * 2 + 4) return null;
  const fits = TURNS.map(turn => fitFigure(figure, region.width, region.height, pad, turn));
  const upright = fits[0]!;
  const largest = fits.reduce((best, fit) => (fit.scale > best.scale ? fit : best));
  const chosen = largest.scale >= upright.scale * TURN_GAIN ? largest : upright;
  return {
    turned: chosen !== upright,
    lines: figure.lines,
    stars: chosen.stars.map(([x, y, r]) => ({ x: region.left + x, y: region.top + y, r: Math.min(4.2, Math.max(1.9, r * 1.3)) })),
  };
}
