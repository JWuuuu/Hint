/**
 * The sign-in screen makes a profile that lives only on this device: there is
 * no account behind it yet. Builds leave it out, on the storage page and at
 * its own addresses, unless VITE_HINT_SHOW_PROFILE_ACCESS=1 is set.
 */
export function profileAccessEnabled(): boolean {
  return import.meta.env.VITE_HINT_SHOW_PROFILE_ACCESS === "1";
}
