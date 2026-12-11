import "../components/tarot-room-theme.css";
import type { RoomBackgroundId } from "../../hold/useHoldFlow";

// Old readings may contain a room that is no longer available.
function roomId(backgroundId: string | undefined): RoomBackgroundId {
  if (backgroundId === "dawn" || backgroundId === "sea") return backgroundId;
  return "stars";
}

export function getTarotRoomSurfaceBackground(backgroundId: string | undefined) {
  return `var(--tarot-room-${roomId(backgroundId)}-surface)`;
}

export function getTarotRoomStarClassName(backgroundId: string | undefined) {
  return `tarot-room-specks tarot-room-specks-${roomId(backgroundId)}`;
}
