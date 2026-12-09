// @vitest-environment jsdom
import { afterEach, expect, it } from "vitest";
import { lockNativeViewportScale } from "./runtime";

const viewport = () => document.querySelector('meta[name="viewport"]')?.getAttribute("content");
const setViewport = (content: string) => { document.head.innerHTML = `<meta name="viewport" content="${content}">`; };
afterEach(() => { document.head.innerHTML = ""; });

it("pins the scale inside the app so a focused field cannot leave the page zoomed in", () => {
  setViewport("width=device-width, initial-scale=1.0, viewport-fit=cover");
  lockNativeViewportScale();
  expect(viewport()).toBe("width=device-width, initial-scale=1.0, viewport-fit=cover, maximum-scale=1, user-scalable=no");
});

it("replaces an earlier scale rule instead of repeating it", () => {
  setViewport("width=device-width, maximum-scale=5, user-scalable=yes, viewport-fit=cover");
  lockNativeViewportScale();
  lockNativeViewportScale();
  expect(viewport()).toBe("width=device-width, viewport-fit=cover, maximum-scale=1, user-scalable=no");
});

it("does nothing on a page without a viewport rule", () => {
  expect(() => lockNativeViewportScale()).not.toThrow();
});
