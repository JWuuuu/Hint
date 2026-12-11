/**
 * Collection and Personalities are closed for now (src/lib/releaseFeatures.ts):
 * nothing links to them and their addresses lead back to Today. The checks that
 * exercise those rooms run only when a build shows them again:
 *
 *   VITE_HINT_SHOW_CLOSED_ROOMS=1 pnpm exec playwright test
 *
 * (The development server started by the suite inherits the variable.)
 */
export const CLOSED_ROOMS_SHOWN = process.env.VITE_HINT_SHOW_CLOSED_ROOMS === "1";
export const CLOSED_ROOMS_REASON = "Collection and Personalities are closed for now";
const CLOSED = /^\/app\/(collection|personalities)(?=[/?#]|$)/;

/** Drops the closed rooms from a list of addresses, unless this run shows them. */
export function openRooms<T extends string>(routes: readonly T[]): T[] {
  return CLOSED_ROOMS_SHOWN ? [...routes] : routes.filter(route => !CLOSED.test(route));
}
