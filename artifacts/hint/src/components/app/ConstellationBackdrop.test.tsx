/** @vitest-environment jsdom */
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ConstellationBackdrop } from "./ConstellationBackdrop";
import type { ConstellationConfig } from "./constellationBackground";

const policy = { reduced: false, pageVisible: true };
vi.mock("../../lib/motionPolicy", () => ({ useMotionPolicy: () => policy }));
const draw = vi.hoisted(() => vi.fn());
vi.mock("./constellationBackground", async original => ({
  ...await original<typeof import("./constellationBackground")>(),
  createConstellationRenderer: () => ({ draw }),
  paintConstellationBackground: () => undefined,
}));

const frames = new Map<number, FrameRequestCallback>();
const fonts = new EventTarget();
let top: number;
let measurements: number;
function paint(now: number) {
  const callbacks = [...frames.values()];
  frames.clear();
  callbacks.forEach(callback => callback(now));
}
function clearance() {
  const options: ConstellationConfig = draw.mock.calls.at(-1)![4];
  return options.clearance!(100, 100, 24);
}
function scene(theme = "bright") {
  return <main data-hint-theme={theme}><ConstellationBackdrop /><div data-testid="scroll">Words</div></main>;
}

beforeEach(() => {
  top = 200;
  measurements = 0;
  policy.reduced = false;
  policy.pageVisible = true;
  draw.mockClear();
  let id = 0;
  vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) => { frames.set(++id, fn); return id; });
  vi.stubGlobal("cancelAnimationFrame", (key: number) => frames.delete(key));
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ setTransform() {} } as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 400, 800));
  vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(400);
  vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(800);
  vi.spyOn(performance, "now").mockReturnValue(0);
  Object.defineProperty(document, "fonts", { configurable: true, value: fonts });
  Object.defineProperty(Range.prototype, "getClientRects", { configurable: true, value: () => {
    measurements++;
    return [new DOMRect(50, top, 100, 20)];
  } });
});

afterEach(() => {
  cleanup();
  frames.clear();
  Reflect.deleteProperty(document, "fonts");
  Reflect.deleteProperty(Range.prototype, "getClientRects");
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("uses the latest words on the next sky paint, measuring a burst of scrolls just once", () => {
  const view = render(scene());
  expect(clearance()).toBe(1);
  const scroll = view.getByTestId("scroll");
  top = 90;
  scroll.dispatchEvent(new Event("scroll"));
  scroll.dispatchEvent(new Event("scroll"));
  paint(36);
  expect(clearance()).toBe(0);
  expect(measurements).toBe(2);
  paint(72);
  expect(measurements).toBe(2);
});

it("rechecks still words when fonts finish loading or the theme changes", async () => {
  policy.reduced = true;
  const view = render(scene());
  expect(clearance()).toBe(1);
  top = 90;
  fonts.dispatchEvent(new Event("loadingdone"));
  paint(16);
  expect(clearance()).toBe(0);
  expect(frames.size).toBe(0);
  top = 200;
  view.rerender(scene("dark"));
  await Promise.resolve();
  paint(32);
  expect(clearance()).toBe(1);
  expect(view.container.querySelector("canvas")?.dataset.backgroundTheme).toBe("dark");
  view.unmount();
  fonts.dispatchEvent(new Event("loadingdone"));
  expect(frames.size).toBe(0);
});

it("leaves the hidden page idle and measures current positions on resume", () => {
  policy.pageVisible = false;
  const view = render(scene());
  expect(measurements).toBe(0);
  expect(frames.size).toBe(0);
  top = 90;
  policy.pageVisible = true;
  view.rerender(scene());
  expect(clearance()).toBe(0);
  expect(measurements).toBe(1);
});
