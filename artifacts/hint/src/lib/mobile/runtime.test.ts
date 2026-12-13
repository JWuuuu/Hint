// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { configureMobileRuntime, lockNativeViewportScale } from "./runtime";

vi.mock("./dynamicType", () => ({ observeDynamicType: vi.fn() }));
vi.mock("./iosKeyboard", () => ({ followKeyboard: vi.fn() }));

const viewport = () => document.querySelector('meta[name="viewport"]')?.getAttribute("content");
const setViewport = (content: string) => { document.head.innerHTML = `<meta name="viewport" content="${content}">`; };
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.head.innerHTML = "";
  history.replaceState(null, "", "/");
});

it("starts iOS at the first real route and preserves invite, replay and history state", () => {
  vi.stubGlobal("Capacitor", { isNativePlatform: () => true, getPlatform: () => "ios" });
  history.replaceState({ visit: 1 }, "", "/?tester=TEST-0000&onboarding=reset#sky");
  const length = history.length;
  configureMobileRuntime();
  expect(location.pathname + location.search + location.hash).toBe("/app?tester=TEST-0000&onboarding=reset#sky");
  expect(history.length).toBe(length);
  expect(history.state).toEqual({ visit: 1 });
});

it("leaves iOS deep links and other platforms alone", () => {
  configureMobileRuntime();
  expect(location.pathname).toBe("/");
  vi.stubGlobal("Capacitor", { isNativePlatform: () => true, getPlatform: () => "ios" });
  history.replaceState(null, "", "/app/readings/letter");
  configureMobileRuntime();
  expect(location.pathname).toBe("/app/readings/letter");
});

it("continues into the existing redirect when native history cannot be replaced", () => {
  vi.stubGlobal("Capacitor", { isNativePlatform: () => true, getPlatform: () => "ios" });
  vi.spyOn(history, "replaceState").mockImplementationOnce(() => { throw new DOMException(); });
  expect(configureMobileRuntime).not.toThrow();
  expect(location.pathname).toBe("/");
});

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
