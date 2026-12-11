// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterAll, afterEach, beforeEach, expect, it, vi } from "vitest";
import { configureApiClient } from "../../lib/api";
import { startIdentityCoordination } from "../../lib/identity";
import { LanguageProvider } from "../../lib/i18n";
import { markRoomVisitClosed } from "../../components/app/roomVisits";
import { JournalView } from "./JournalView";
import { readJournalDraftRecord } from "./journalDraft";

vi.hoisted(() => { vi.stubEnv("VITE_API_BASE_URL", ""); });
afterAll(() => { vi.unstubAllEnvs(); });

const client = new QueryClient();
const earlier = { id: "earlier", anonId: "remote-reader", body: "My previous page", createdAt: "2026-12-10T12:00:00Z" };
const starting = () => new Response("<html>Starting</html>", { headers: { "Content-Type": "text/html" } });
const openJournal = () => render(<QueryClientProvider client={client}><LanguageProvider><JournalView /></LanguageProvider></QueryClientProvider>);

beforeEach(() => {
  localStorage.setItem("hint_anon_id", "reader");
  localStorage.setItem("hint_device_session_v1::reader",
    JSON.stringify({ token: "x".repeat(64), ownerId: "remote-reader", expiresAt: "2099-01-01" }));
  vi.stubGlobal("navigator", { onLine: true, locks: { request: (_: string, _opts: unknown, work: () => unknown) => work() } });
  configureApiClient();
});

afterEach(() => {
  cleanup();
  client.clear();
  startIdentityCoordination()();
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
});

it("offers a retry when history returns a startup page and keeps the last valid pages on a bad refresh", async () => {
  const request = vi.fn()
    .mockResolvedValueOnce(starting())
    .mockResolvedValueOnce(Response.json([earlier]))
    .mockResolvedValueOnce(Response.json([null]));
  vi.stubGlobal("fetch", request);
  openJournal();
  await screen.findByText(/past pages couldn’t be loaded/);
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await screen.findByText(earlier.body);
  await client.invalidateQueries();
  await screen.findByText(/past pages couldn’t be loaded/);
  expect(screen.getByText(earlier.body)).toBeTruthy();
  expect(request).toHaveBeenCalledTimes(3);
});

it.each([
  { name: "a startup page", failure: starting },
  { name: "a service error", failure: () => new Response(null, { status: 503 }) },
  { name: "an empty response", failure: () => new Response(null, { status: 204 }) },
  { name: "a different page", failure: () => Response.json(earlier) },
])("keeps the draft and retry key when saving returns $name", async ({ failure }) => {
  const attempts: unknown[] = [];
  const page = { ...earlier, id: "new", title: "Today", body: "I noticed the morning light", mood: "still" };
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
    if (init.method === "GET") return Response.json(attempts.length < 2 ? [earlier] : [page, earlier]);
    attempts.push(JSON.parse(String(init.body)));
    return attempts.length === 1 ? failure() : Response.json(page, { status: 201 });
  }));
  const first = openJournal();
  await screen.findByText(earlier.body);
  fireEvent.change(screen.getByTestId("input-journal-title"), { target: { value: " Today " } });
  fireEvent.change(screen.getByTestId("input-journal-body"), { target: { value: " I noticed the morning light " } });
  fireEvent.click(screen.getByTestId("mood-still"));
  const draft = readJournalDraftRecord("reader");
  expect(draft.submission?.clientRequestId).toEqual(expect.any(String));
  fireEvent.click(screen.getByTestId("button-save-journal"));
  await screen.findByText(/couldn’t confirm the save/);
  expect(screen.queryByText(/Page kept/)).toBeNull();
  expect(screen.getByTestId("input-journal-body")).toHaveProperty("value", " I noticed the morning light ");
  expect(readJournalDraftRecord("reader")).toEqual(draft);

  first.unmount();
  markRoomVisitClosed("journal");
  openJournal();
  fireEvent.click(screen.getByRole("button", { name: "Restore draft" }));
  expect(screen.getByTestId("input-journal-body")).toHaveProperty("value", " I noticed the morning light ");
  expect(attempts).toHaveLength(1);
  fireEvent.click(screen.getByTestId("button-save-journal"));
  await screen.findByText(/Page kept/);
  expect(attempts).toEqual(Array(2).fill({ anonId: "reader", title: page.title, body: page.body, mood: page.mood, ...draft.submission }));
  expect(readJournalDraftRecord("reader").draft.body).toBe("");
  expect(screen.getByText(page.body)).toBeTruthy();
});
