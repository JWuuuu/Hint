import { useSyncExternalStore } from "react";
import { getAnonId } from "./identity";

/**
 * The picture a person chose for their Profile. It stays on this device, kept with the local profile it
 * belongs to, and is never sent to Hint's services. Without one, Profile shows their Sun constellation.
 */
const PREFIX = "hint_profile_picture_v1:";
const CHANGED = "hint:profile-picture";
/** Square side of the kept picture, in px: sharp at 3x for the 124 px portrait, about 30 KB as JPEG. */
export const PROFILE_PICTURE_SIZE = 384;

const keyFor = (owner: string) => `${PREFIX}${owner}`;
const notify = () => { if (typeof window !== "undefined") window.dispatchEvent(new Event(CHANGED)); };

export function readProfilePicture(owner: string = getAnonId()): string | null {
  try {
    const value = localStorage.getItem(keyFor(owner));
    return value && /^data:image\/(?:jpeg|png|webp);base64,/.test(value) ? value : null;
  } catch { return null; }
}

/** Keeps `picture` for `owner`. Returns false when the device would not store it. */
export function saveProfilePicture(picture: string, owner: string = getAnonId()): boolean {
  let saved = false;
  try {
    localStorage.setItem(keyFor(owner), picture);
    saved = localStorage.getItem(keyFor(owner)) === picture;
  } catch { saved = false; }
  notify();
  return saved;
}

/** Back to the constellation. */
export function clearProfilePicture(owner: string = getAnonId()): boolean {
  const key = keyFor(owner);
  try {
    localStorage.removeItem(key);
    if (localStorage.getItem(key) !== null) return false;
  } catch { return false; }
  notify();
  return true;
}

function subscribe(listener: () => void) {
  const onStorage = (event: StorageEvent) => { if (event.key === null || event.key.startsWith(PREFIX)) listener(); };
  window.addEventListener(CHANGED, listener);
  window.addEventListener("storage", onStorage);
  return () => { window.removeEventListener(CHANGED, listener); window.removeEventListener("storage", onStorage); };
}

/** The current local profile's picture, or null for the constellation. */
export function useProfilePicture(): string | null {
  return useSyncExternalStore(subscribe, () => readProfilePicture(), () => null);
}

/** Where `width` × `height` is cut to the largest centred square: the part a round portrait shows. */
export function centreSquare(width: number, height: number) {
  const side = Math.min(width, height);
  return { x: (width - side) / 2, y: (height - side) / 2, side };
}

/**
 * Turns a chosen photo into the kept picture: the centred square, scaled to PROFILE_PICTURE_SIZE, as JPEG.
 * Rejects anything the browser cannot open as an image.
 */
export async function prepareProfilePicture(file: Blob, size = PROFILE_PICTURE_SIZE): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("not an image");
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.decoding = "async";
    image.src = url;
    await image.decode();
    const width = image.naturalWidth, height = image.naturalHeight;
    if (!width || !height) throw new Error("empty image");
    const { x, y, side } = centreSquare(width, height);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("no canvas");
    context.imageSmoothingQuality = "high";
    context.drawImage(image, x, y, side, side, 0, 0, size, size);
    const picture = canvas.toDataURL("image/jpeg", .86);
    if (!picture.startsWith("data:image/jpeg")) throw new Error("not encoded");
    return picture;
  } finally {
    URL.revokeObjectURL(url);
  }
}
