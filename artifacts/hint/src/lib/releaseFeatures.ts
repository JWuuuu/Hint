/**
 * The sign-in screen makes a profile that lives only on this device: there is
 * no account behind it yet. Builds leave it out, on the storage page and at
 * its own addresses, unless VITE_HINT_SHOW_PROFILE_ACCESS=1 is set.
 */
export function profileAccessEnabled(): boolean {
  return import.meta.env.VITE_HINT_SHOW_PROFILE_ACCESS === "1";
}

/**
 * Rooms the team has closed for now. Their code and tests stay; a build shows
 * them again only with VITE_HINT_SHOW_CLOSED_ROOMS=1. While closed, nothing in
 * the app links to them and their addresses lead back to Today.
 */
export const CLOSED_ROOMS = ["collection", "personalities"] as const;
export type ClosedRoom = (typeof CLOSED_ROOMS)[number];

export function closedRoomsShown(): boolean {
  return import.meta.env.VITE_HINT_SHOW_CLOSED_ROOMS === "1";
}

/** True when a path such as "/app/collection" or "/personalities" belongs to a room that is closed right now. */
export function roomClosed(path: string | null | undefined): boolean {
  if (!path || closedRoomsShown()) return false;
  const pathname = path.split(/[?#]/, 1)[0] ?? "";
  const room = pathname.replace(/^\/app(?=\/|$)/, "").split("/")[1];
  return (CLOSED_ROOMS as readonly string[]).includes(room ?? "");
}

// Enable only for an API with the recovery migration and transfer routes.
export function recoveryEnabled() {
  return import.meta.env.VITE_HINT_RECOVERY === "1" || import.meta.env.MODE === "development";
}
