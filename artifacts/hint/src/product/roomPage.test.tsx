// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { LanguageProvider } from "../lib/i18n";
import { afterPaint, preloadable } from "../lib/preload";
import { RouteLoader } from "./RouteLoader";
import { roomPage } from "./roomPage";

afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it("preloads only after a paint and cancels stale or hidden work", () => {
  vi.useFakeTimers();
  const warm = vi.fn();
  vi.stubGlobal("requestIdleCallback", undefined);
  vi.stubGlobal("requestAnimationFrame", (run: () => void) => window.setTimeout(run, 16));
  vi.stubGlobal("cancelAnimationFrame", window.clearTimeout);
  const cancel = afterPaint(warm);
  vi.advanceTimersByTime(16);
  expect(warm).not.toHaveBeenCalled();
  cancel();
  vi.runAllTimers();
  expect(warm).not.toHaveBeenCalled();
  afterPaint(warm);
  vi.runAllTimers();
  expect(warm).toHaveBeenCalledOnce();
  vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
  afterPaint(warm);
  vi.runAllTimers();
  expect(warm).toHaveBeenCalledOnce();
});

it("retries a failed warm-up and renders an already warm screen synchronously without a status flash", async () => {
  const Screen = () => <input aria-label="Question" />;
  const importer = vi.fn().mockRejectedValueOnce(Error("offline")).mockResolvedValue({ Screen });
  const room = preloadable<{ Screen: typeof Screen }>(importer);
  const Page = roomPage(room, module => module.Screen);
  room.warm();
  await expect(room.load()).rejects.toThrow("offline");
  await room.load();
  expect(importer).toHaveBeenCalledTimes(2);
  const view = () => <LanguageProvider><RouteLoader route="/ask"><Page /></RouteLoader></LanguageProvider>;
  const result = render(view());
  const question = screen.getByLabelText("Question");
  expect(document.querySelector("[data-room-loading]")).toBeNull();
  result.rerender(view());
  expect(screen.getByLabelText("Question")).toBe(question);
});

it("holds back the status message on a fast local import but still explains a slow one", async () => {
  vi.useFakeTimers();
  const room = preloadable(() => new Promise<() => null>(() => {}));
  const Page = roomPage(room, component => component);
  render(<LanguageProvider><RouteLoader route="/app"><Page /></RouteLoader></LanguageProvider>);
  expect(document.querySelector("[data-room-loading]")).toBeTruthy();
  expect(screen.queryByRole("status")).toBeNull();
  await act(async () => { vi.advanceTimersByTime(400); });
  expect(screen.getByRole("status").textContent).toBe("Opening the room…");
});
