export type PickWheelStageSize = {
  width: number;
  height: number;
};

export type PickWheelGeometry = {
  centerX: number;
  centerY: number;
  radius: number;
  startAngle: number;
};

export type PickWheelLayout = {
  x: number;
  y: number;
  rotate: number;
  zIndex: number;
  angle: number;
};

export const TAROT_PHONE_FRAME_MAX_WIDTH = 440;
export const PICK_WHEEL_CARD_W = 84;
export const PICK_WHEEL_CARD_H = 134;
export const PICK_WHEEL_CARD_W_ZOOM = 124;
export const PICK_WHEEL_CARD_H_ZOOM = 198;
/**
 * How far the cards travel along the arc for each pixel the finger moves. The
 * deck runs a little ahead of the finger, and by the same amount on every
 * phone. (It used to turn a fixed 0.0048 rad per pixel: twice the finger's
 * speed on a large iPhone, which felt too fast.)
 */
export const PICK_WHEEL_DRAG_RATIO = 1.3;

/** Radians the wheel turns per pixel of drag, for a wheel of this radius. */
export function pickWheelDragSensitivity(radius: number) {
  return PICK_WHEEL_DRAG_RATIO / Math.max(radius, 1);
}
export const PICK_WHEEL_STEP_SCALE = 0.74;

export function pickWheelStep(total: number) {
  return ((Math.PI * 2) / Math.max(total, 1)) * PICK_WHEEL_STEP_SCALE;
}

export function positiveModulo(value: number, total: number) {
  return ((value % total) + total) % total;
}

export function wheelDisplayNumber(index: number, total: number) {
  return positiveModulo(index, total) + 1;
}

export function getTarotPhoneStageSize(): PickWheelStageSize {
  if (typeof window === "undefined") return { width: 390, height: 844 };
  return {
    width: Math.min(window.innerWidth, TAROT_PHONE_FRAME_MAX_WIDTH),
    height: window.innerHeight,
  };
}

// This is the legacy lower-right wheel. Expanded mode changes card size only.
export function getPickWheelGeometry(
  size: PickWheelStageSize,
  _zoomed = false,
  reservedTop = 0,
): PickWheelGeometry {
  const shorter = Math.min(size.width, size.height);
  const baseRadius = shorter * 0.95;
  return {
    centerX: size.width,
    // Card anchors sit at their bottom edge. Reserve the entire rotated card,
    // its lifted state and number, rather than only keeping the arc line clear.
    centerY: Math.max(size.height + baseRadius * 0.43, reservedTop + baseRadius + Math.hypot(PICK_WHEEL_CARD_H + 38, PICK_WHEEL_CARD_W / 2)),
    radius: baseRadius,
    startAngle: -Math.PI * 0.86,
  };
}

export function pickWheelCardSize(zoomed: boolean) {
  return zoomed
    ? { width: PICK_WHEEL_CARD_W_ZOOM, height: PICK_WHEEL_CARD_H_ZOOM, armedScale: 1.035, armedLift: 12 }
    : { width: PICK_WHEEL_CARD_W, height: PICK_WHEEL_CARD_H, armedScale: 1.055, armedLift: 14 };
}

// The iPad shows the complete sector from the first slot to the top of
// the wheel. Allow for the outer number on a lifted card at either end.
export function fitPadPickFan(
  wheel: PickWheelGeometry,
  size: PickWheelStageSize,
  top: number,
  zoomed: boolean,
): PickWheelGeometry | undefined {
  const inset = 16;
  const card = pickWheelCardSize(zoomed);
  const halfWidth = card.width / 2 * card.armedScale;
  const numberSpace = zoomed ? 32 : 26;
  const reach = (card.height + numberSpace) * card.armedScale + card.armedLift;
  const across = -Math.cos(wheel.startAngle);
  const rise = -Math.sin(wheel.startAngle);
  const width = size.width - 2 * inset;
  const height = size.height - top - 2 * inset;
  // The first card is tilted. Its outer corner sets the left limit,
  // and its lower corner sets the bottom limit. The last card is upright.
  const radius = Math.min(
    wheel.radius,
    (width - (1 + rise) * halfWidth) / across - reach,
    (height - halfWidth - reach) / (1 - rise),
  );
  // A short floating window may lack room for the sector. Keep the
  // existing scrolling wheel there instead of stacking cards at one point.
  if (radius < card.width * 2) return undefined;
  const fanWidth = (radius + reach) * across + (1 + rise) * halfWidth;
  const fanHeight = radius * (1 - rise) + reach + halfWidth;
  return {
    ...wheel,
    radius,
    centerX: size.width - inset - halfWidth - (width - fanWidth) / 2,
    centerY: top + inset + radius + reach + (height - fanHeight) / 2,
  };
}

export function getPickWheelLayout(
  index: number,
  rotation: number,
  total: number,
  geometry: PickWheelGeometry,
): PickWheelLayout {
  const angle = geometry.startAngle + rotation + index * pickWheelStep(total);
  const x = geometry.centerX + Math.cos(angle) * geometry.radius;
  const y = geometry.centerY + Math.sin(angle) * geometry.radius;
  return {
    x,
    y,
    rotate: angle + Math.PI / 2,
    // The fan is stacked from left to right: every card toward the right edge
    // stays behind its left-hand neighbor, including while the wheel rotates.
    zIndex: 100_000 - index,
    angle,
  };
}
