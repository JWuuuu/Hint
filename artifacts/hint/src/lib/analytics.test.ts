// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { trackEvent } from "./analytics";

afterEach(() => {
  delete window.posthog;
  history.replaceState(null, "", "/");
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

it("reports the room on a normal launch under the configured base", () => {
  vi.stubEnv("BASE_URL", "/hint/");
  history.replaceState(null, "", "/hint/app/tarot");
  window.posthog = { capture: vi.fn() };
  trackEvent("app_opened", { theme: "dark" });
  expect(window.posthog.capture).toHaveBeenCalledWith("app_opened", expect.objectContaining({
    path: "/app/tarot", route: "/app/tarot", theme: "dark",
  }));
});

it.each([
  "/app/compatibility/invite/private-token",
  "/compatibility/invite/private-token",
  "/app/readings/private-id",
  "/app/ask?conversation=private-id",
  "/app/profile#private-details",
])("keeps private URLs out of the collector and development logs on %s", (path) => {
  history.replaceState(null, "", path);
  const info = vi.spyOn(console, "info").mockImplementation(() => {});
  const collector = { identify: vi.fn(), capture: vi.fn() };
  window.posthog = collector;
  trackEvent("app_opened");
  delete window.posthog;
  trackEvent("app_opened");
  expect(collector.identify).not.toHaveBeenCalled();
  expect(collector.capture).not.toHaveBeenCalled();
  expect(info).not.toHaveBeenCalled();
});
