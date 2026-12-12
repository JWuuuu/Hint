import "../components/tarot-room-theme.css";
import { roomBackgroundId } from "./roomBackgrounds";

export function getTarotRoomSurfaceBackground(backgroundId: string | undefined) {
  return `var(--tarot-room-${roomBackgroundId(backgroundId)}-surface)`;
}

export function getTarotRoomStarClassName(backgroundId: string | undefined) {
  return `tarot-room-specks tarot-room-specks-${roomBackgroundId(backgroundId)}`;
}
