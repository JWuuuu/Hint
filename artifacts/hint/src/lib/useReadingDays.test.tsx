// @vitest-environment jsdom
import { createElement, type PropsWithChildren } from "react";
import { act, cleanup, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useReadingDays } from "./useReadingDays";
import { apiFetch } from "./api";
import { getAnonId } from "./identity";

vi.mock("./api", () => ({ apiFetch: vi.fn(), apiUrl: (path: string) => path }));
const clients: QueryClient[] = [];
let frames = new Map<number, FrameRequestCallback>(), nextFrame = 0;
const advance = async (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const draw = async () => {
  await act(async () => { const pending = [...frames.values()]; frames.clear(); pending.forEach(callback => callback(performance.now())); });
  await advance();
};
beforeEach(() => {
  localStorage.clear(); vi.mocked(apiFetch).mockReset(); vi.useFakeTimers();
  frames = new Map(); nextFrame = 0;
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => { frames.set(++nextFrame, callback); return nextFrame; });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id));
});
afterEach(() => { cleanup(); clients.forEach(client => client.clear()); clients.length = 0; vi.useRealTimers(); vi.unstubAllGlobals(); });
function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: 0 } } }); clients.push(client);
  const wrapper = ({ children }: PropsWithChildren) => createElement(QueryClientProvider, { client }, children);
  return { client, ...renderHook(useReadingDays, { wrapper }) };
}

it("defers a retry during replacement and receives its dates when the same document resumes, without focus", async () => {
  vi.mocked(apiFetch).mockResolvedValueOnce(new Response("unavailable", { status: 503 }))
    .mockResolvedValueOnce(new Response(JSON.stringify(["2026-12-03"])));
  const hook = mount();
  expect(hook.result.current.data).toBeUndefined();
  await advance();
  window.dispatchEvent(new Event("beforeunload", { cancelable: true }));
  await advance(1600);
  expect(apiFetch).toHaveBeenCalledOnce();
  expect(frames.size).toBe(1);
  await draw();
  expect(hook.result.current.data).toEqual(["2026-12-03"]);
  expect(apiFetch).toHaveBeenCalledTimes(2);
});

it("preserves cached dates while the pending document cannot draw", async () => {
  vi.mocked(apiFetch).mockResolvedValue(new Response("unavailable", { status: 503 }));
  const hook = mount();
  await act(async () => { await vi.advanceTimersByTimeAsync(0); });
  expect(apiFetch).toHaveBeenCalledOnce();
  hook.client.setQueryData(["reading-days", getAnonId()], ["2026-12-02"]);
  await act(async () => { window.dispatchEvent(new Event("beforeunload", { cancelable: true })); await vi.advanceTimersByTimeAsync(0); });
  await act(async () => { await vi.advanceTimersByTimeAsync(1600); });
  expect(apiFetch).toHaveBeenCalledOnce();
  expect(hook.client.getQueryData(["reading-days", getAnonId()])).toEqual(["2026-12-02"]);
});

it("keeps the retry and reports a real service failure when departure is prevented", async () => {
  vi.mocked(apiFetch).mockResolvedValue(new Response("unavailable", { status: 503 }));
  const hook = mount();
  expect(hook.result.current.error).toBeNull();
  await act(async () => { await vi.advanceTimersByTimeAsync(0); });
  const prevent = (event: Event) => event.preventDefault();
  window.addEventListener("beforeunload", prevent, { once: true });
  await act(async () => { window.dispatchEvent(new Event("beforeunload", { cancelable: true })); await vi.advanceTimersByTimeAsync(1100); });
  await draw();
  expect(apiFetch).toHaveBeenCalledTimes(2);
  expect(hook.result.current.error?.message).toBe("Reading dates unavailable");
});

it("cancels the deferred frame if Daily unmounts before the document resumes", async () => {
  vi.mocked(apiFetch).mockResolvedValue(new Response("unavailable", { status: 503 }));
  const hook = mount();
  await advance();
  window.dispatchEvent(new Event("beforeunload"));
  await advance(1100);
  expect(frames.size).toBe(1);
  hook.unmount();
  expect(frames.size).toBe(0);
  await draw();
  expect(apiFetch).toHaveBeenCalledOnce();
});

it("does not add network requests on ordinary focus or pageshow", async () => {
  vi.mocked(apiFetch).mockImplementation(async () => new Response(JSON.stringify(["2026-12-03"])));
  const hook = mount();
  expect(hook.result.current.data).toBeUndefined();
  await advance();
  expect(hook.result.current.data).toEqual(["2026-12-03"]);
  await act(async () => { window.dispatchEvent(new Event("focus")); window.dispatchEvent(new Event("pageshow")); });
  expect(apiFetch).toHaveBeenCalledOnce();
});

it("keeps cached dates when a server returns an object instead of the list", async () => {
  vi.mocked(apiFetch).mockImplementation(async () => Response.json({ error: "starting" }));
  const hook = mount();
  hook.client.setQueryData(["reading-days", getAnonId()], ["2026-12-02"]);
  await advance(1600);
  expect(hook.result.current.error?.message).toBe("Reading dates unavailable");
  expect(hook.result.current.data).toEqual(["2026-12-02"]);
});
