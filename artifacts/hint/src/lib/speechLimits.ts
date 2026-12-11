/** Listening ends by itself after this much quiet; Confirm and Cancel end it sooner. */
export const SILENCE_LIMIT_MS = 60_000;
/** A noisy room can never look quiet, so one turn also has a hard ceiling. */
export const LISTENING_LIMIT_MS = 5 * 60_000;
