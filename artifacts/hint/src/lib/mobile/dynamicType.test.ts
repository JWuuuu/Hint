// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { observeDynamicType } from "./dynamicType";

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it("follows an iOS text size change and restores standard type without scaling the root", () => {
  let resize!: () => void;
  let size = 17;
  const disconnect = vi.fn();
  vi.stubGlobal("ResizeObserver", class {
    constructor(update: () => void) { resize = update; }
    observe() {}
    disconnect = disconnect;
  });
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(() => new DOMRect(0, 0, size, 0));
  const root = document.documentElement;
  const stop = observeDynamicType();
  expect(document.body.lastElementChild?.getAttribute("aria-hidden")).toBe("true");
  expect(root.dataset.hintLargeText).toBeUndefined();
  size = 53;
  resize();
  expect(root.dataset.hintLargeText).toBe("true");
  expect(Number(root.style.getPropertyValue("--hint-type-scale"))).toBeCloseTo(53 / 17);
  expect(root.style.fontSize).toBe("");
  size = 17;
  document.dispatchEvent(new Event("visibilitychange"));
  expect(root.dataset.hintLargeText).toBeUndefined();
  expect(root.style.getPropertyValue("--hint-type-scale")).toBe("");
  stop();
  expect(disconnect).toHaveBeenCalledOnce();
  expect(document.body.childElementCount).toBe(0);
});
