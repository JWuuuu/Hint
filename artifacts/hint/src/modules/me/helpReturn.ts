/**
 * Help pages are separate routes. These notes let Your space put a person
 * back on the row they opened, and let a help page tell a visit from inside
 * the app from a direct link. They live in memory for the current page load
 * only: nothing is stored and nothing personal is kept.
 */
export const HELP_DESTINATIONS = ["about", "contact", "privacy", "terms", "disclaimer"] as const;
export type HelpDestination = typeof HELP_DESTINATIONS[number];

/** A note older than this belongs to an earlier visit and is ignored. */
const FRESH_MS = 4000;
type Note = { id: HelpDestination; at: number };
let opened: Note | null = null;
let left: Note | null = null;
const fresh = (note: Note | null): note is Note => note !== null && Date.now() - note.at < FRESH_MS;

/** A help row or link inside the app was activated. */
export function noteHelpOpened(id: HelpDestination) { opened = { id, at: Date.now() }; }
/** True when this help page was just opened from inside the app. */
export function openedFromApp(id: HelpDestination) { return fresh(opened) && opened.id === id; }
export function clearHelpOpened() { opened = null; }

/** A help page was left, by its Back control or by any other navigation. */
export function noteHelpLeft(id: HelpDestination) { left = { id, at: Date.now() }; }
/** The help row to return to, when the person has only just left that page. */
export function helpReturnTarget(): HelpDestination | null { return fresh(left) ? left.id : null; }
export function clearHelpReturn() { left = null; }
