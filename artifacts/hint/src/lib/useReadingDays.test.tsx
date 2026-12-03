// @vitest-environment jsdom
import { createElement, type PropsWithChildren } from "react";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useReadingDays } from "./useReadingDays";
import { apiFetch } from "./api";
import { getAnonId } from "./identity";

vi.mock("./api", () => ({ apiFetch: vi.fn(), apiUrl: (path: string) => path }));
const clients: QueryClient[] = [];
beforeEach(() => { localStorage.clear(); vi.mocked(apiFetch).mockReset(); });
afterEach(() => { cleanup(); clients.forEach(client => client.clear()); clients.length = 0; vi.useRealTimers(); });
function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: 0 } } }); clients.push(client);
  const wrapper = ({ children }: PropsWithChildren) => createElement(QueryClientProvider, { client }, children);
  return { client, ...renderHook(useReadingDays, { wrapper }) };
}

it("aborts a pending calendar read on document departure and restores it on pageshow", async () => {
  let signal!: AbortSignal;
  vi.mocked(apiFetch).mockImplementationOnce((_url, init) => {
    signal = init!.signal!;
    return new Promise((_resolve, reject) => signal.addEventListener("abort", () => reject(new DOMException("Cancelled", "AbortError"))));
  }).mockResolvedValue(new Response(JSON.stringify(["2026-12-03"])));
  const hook = mount();
  expect(hook.result.current.data).toBeUndefined();
  await waitFor(() => expect(apiFetch).toHaveBeenCalledOnce());
  await act(async () => { window.dispatchEvent(new Event("beforeunload", { cancelable: true })); });
  await waitFor(() => expect(signal.aborted).toBe(true));
  expect(hook.result.current.error).toBeNull();
  await act(async () => { window.dispatchEvent(new Event("pageshow")); });
  await waitFor(() => expect(hook.result.current.data).toEqual(["2026-12-03"]));
  expect(apiFetch).toHaveBeenCalledTimes(2);
});

it("cancels the retry timer before pagehide while preserving cached dates", async () => {
  vi.useFakeTimers();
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
  vi.useFakeTimers();
  vi.mocked(apiFetch).mockResolvedValue(new Response("unavailable", { status: 503 }));
  const hook = mount();
  await act(async () => { await vi.advanceTimersByTimeAsync(0); });
  const prevent = (event: Event) => event.preventDefault();
  window.addEventListener("beforeunload", prevent, { once: true });
  await act(async () => { window.dispatchEvent(new Event("beforeunload", { cancelable: true })); await vi.advanceTimersByTimeAsync(1100); });
  expect(apiFetch).toHaveBeenCalledTimes(2);
  expect(hook.result.current.error?.message).toBe("Reading dates unavailable");
});

it("does not leave a cancellation listener after Daily unmounts", async () => {
  vi.mocked(apiFetch).mockResolvedValue(new Response("[]"));
  const hook = mount();
  await waitFor(() => expect(hook.result.current.isSuccess).toBe(true));
  hook.unmount();
  const cancel = vi.spyOn(hook.client, "cancelQueries");
  await act(async () => { window.dispatchEvent(new Event("pagehide")); window.dispatchEvent(new Event("beforeunload")); });
  expect(cancel).not.toHaveBeenCalled();
});

it("resumes after focus returns from an abandoned navigation, without refetching on ordinary focus", async () => {
  vi.mocked(apiFetch).mockImplementation(async () => new Response(JSON.stringify(["2026-12-03"])));
  const hook = mount();
  expect(hook.result.current.data).toBeUndefined();
  await waitFor(() => expect(hook.result.current.data).toEqual(["2026-12-03"]));
  await act(async () => { window.dispatchEvent(new Event("focus")); window.dispatchEvent(new Event("pageshow")); });
  expect(apiFetch).toHaveBeenCalledOnce();
  await act(async () => { window.dispatchEvent(new Event("pagehide")); window.dispatchEvent(new Event("focus")); });
  await waitFor(() => expect(apiFetch).toHaveBeenCalledTimes(2));
  expect(hook.result.current.data).toEqual(["2026-12-03"]);
});
