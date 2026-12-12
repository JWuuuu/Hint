import { describe, expect, it } from "vitest";
import {
  PICK_WHEEL_CARD_H_ZOOM,
  PICK_WHEEL_CARD_W_ZOOM,
  PICK_WHEEL_STEP_SCALE,
  PICK_WHEEL_CARD_H,
  PICK_WHEEL_CARD_W,
  PICK_WHEEL_DRAG_RATIO,
  fitPadPickFan,
  getPickWheelGeometry,
  getPickWheelLayout,
  pickWheelCardSize,
  pickWheelDragSensitivity,
  pickWheelStep,
} from "./pickWheelGeometry";

describe("legacy tarot pick wheel", () => {
  it.each([{ width: 375, height: 603 }, { width: 440, height: 833 }])("keeps the full rotating fan below the measured selected-card area on $width", size => {
    const reservedTop = 324;
    const geometry = getPickWheelGeometry(size, false, reservedTop);
    for (let index = 0; index < 78; index++) {
      const layout = getPickWheelLayout(index, 0.23, 78, geometry);
      // Bound the complete rotated face, armed lift and its number at every angle.
      const highest = layout.y - Math.hypot(PICK_WHEEL_CARD_H + 38, PICK_WHEEL_CARD_W / 2);
      expect(highest).toBeGreaterThanOrEqual(reservedTop);
    }
  });
  it("keeps the old lower-right arc fixed when expanded", () => {
    const size = { width: 440, height: 956 };
    const compact = getPickWheelGeometry(size, false);
    const expanded = getPickWheelGeometry(size, true);

    expect(expanded).toEqual(compact);
    expect(compact).toEqual({
      centerX: 440,
      centerY: 1135.74,
      radius: 418,
      startAngle: -Math.PI * 0.86,
    });
    expect(PICK_WHEEL_CARD_W_ZOOM).toBe(124);
    expect(PICK_WHEEL_CARD_H_ZOOM).toBe(198);
  });

  it("uses all 78 fixed slots and layers the fan from left to right", () => {
    const geometry = getPickWheelGeometry({ width: 440, height: 956 });
    const first = getPickWheelLayout(0, 0, 78, geometry);
    const next = getPickWheelLayout(1, 0, 78, geometry);

    expect(pickWheelStep(78)).toBeCloseTo((Math.PI * 2 / 78) * PICK_WHEEL_STEP_SCALE);
    expect(next.angle - first.angle).toBeCloseTo(pickWheelStep(78));
    expect(next.x).toBeGreaterThan(first.x);
    expect(next.zIndex).toBeLessThan(first.zIndex);
  });

  it("keeps every next card behind its neighbor at the right edge", () => {
    const geometry = getPickWheelGeometry({ width: 440, height: 956 });
    const card18 = getPickWheelLayout(17, 0, 78, geometry);
    const card19 = getPickWheelLayout(18, 0, 78, geometry);
    const card20 = getPickWheelLayout(19, 0, 78, geometry);
    const card21 = getPickWheelLayout(20, 0, 78, geometry);

    expect(card19.zIndex).toBeLessThan(card18.zIndex);
    expect(card20.zIndex).toBeLessThan(card19.zIndex);
    expect(card21.zIndex).toBeLessThan(card20.zIndex);
  });
});

it("turns the wheel a little ahead of the finger, by the same amount on every phone", () => {
  for (const size of [{ width: 440, height: 956 }, { width: 402, height: 874 }, { width: 375, height: 667 }]) {
    const { radius } = getPickWheelGeometry(size);
    // Cards on the arc travel radius x angle: 1.3 px for each pixel of drag.
    expect(radius * pickWheelDragSensitivity(radius)).toBeCloseTo(PICK_WHEEL_DRAG_RATIO, 10);
  }
  expect(PICK_WHEEL_DRAG_RATIO).toBe(1.3);
  // Slower than the old fixed 0.0048 rad per pixel on a large iPhone, and never infinite for a missing stage.
  expect(pickWheelDragSensitivity(getPickWheelGeometry({ width: 440, height: 956 }).radius)).toBeLessThan(0.0048 * 0.7);
  expect(Number.isFinite(pickWheelDragSensitivity(0))).toBe(true);
});

describe("regular iPad pick fan", () => {
  it.each([
    { width: 820, height: 1076, top: 264 },
    { width: 820, height: 1076, top: 416 },
    { width: 1032, height: 1272, top: 264 },
    { width: 715, height: 716, top: 24 },
    { width: 880, height: 928, top: 24 },
    { width: 820, height: 1076, top: 0 },
    { width: 1032, height: 1272, top: 0 },
    { width: 1180, height: 716, top: 0 },
    { width: 1376, height: 928, top: 0 },
  ])("fits the outer corners and the numbers during a drag on $width × $height below $top", size => {
    const zoomed = size.top === 0;
    const wheel = getPickWheelGeometry(size, zoomed, size.top);
    const fan = fitPadPickFan(wheel, size, size.top, zoomed)!;
    const card = pickWheelCardSize(zoomed);
    expect(fan.startAngle).toBe(wheel.startAngle);

    for (const rotation of [0, 0.015, 0.045]) {
      for (let i = 0; i < 78; i++) {
        const point = getPickWheelLayout(i, rotation, 78, fan);
        if (point.angle > -Math.PI / 2) break;
        const cos = Math.cos(point.angle);
        const sin = Math.sin(point.angle);
        const half = card.width * card.armedScale / 2;
        const length = card.height * card.armedScale + card.armedLift;
        const label = length + (zoomed ? 30 : 24);
        expect(point.x + cos * length + sin * half).toBeGreaterThan(0);
        expect(point.x - sin * half).toBeLessThan(size.width);
        expect(point.y - cos * half).toBeLessThan(size.height);
        expect(point.y + sin * length + cos * half).toBeGreaterThan(size.top);
        expect(point.x + cos * label - 12).toBeGreaterThan(0);
        expect(point.y + sin * label - 10).toBeGreaterThan(size.top);
      }
    }
  });

  it("falls back to the scrolling wheel in a short floating window", () => {
    const size = { width: 736, height: 522 };
    expect(fitPadPickFan(getPickWheelGeometry(size), size, 340, false)).toBeUndefined();
  });
});
