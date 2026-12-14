import type { Request, Response } from "express";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import history from "./history";
import receipts from "./dailyReceipts";

const fixture = vi.hoisted(() => ({
  assigned: true,
  receipt: {
    id: "receipt", anonymousDeviceId: "owner", featureType: "daily-card", dailyKey: "2026-12-11",
    assignedCardId: "0-fool", orientation: "upright", openedAt: null as Date | null, historyExcluded: false,
    assignedAt: new Date("2026-12-11T12:00:00Z"), expiresAt: new Date("2026-12-13T00:00:00Z"),
  },
  pulls: [] as { cardId: string; note: string | null; createdAt: Date; isFlipped: boolean }[],
  clears: [] as { throughDay: string; clearedAt: Date }[],
}));

// Exercise both real routers and the transaction logic with one owner's single assignment.
vi.mock("@workspace/db", () => {
  const dailyReceiptsTable = {}, dailyPullsTable = {}, historyClearsTable = {};
  const tx = {
    execute: vi.fn(),
    select: () => ({ from: (table: object) => ({
      where: () => table === historyClearsTable ? fixture.clears : {
        limit: () => table === dailyReceiptsTable ? (fixture.assigned ? [fixture.receipt] : []) : fixture.pulls,
      },
    }) }),
    update: (table: object) => ({ set: (patch: object) => ({ where: () => ({
      returning: () => [Object.assign(table === dailyReceiptsTable ? fixture.receipt : fixture.pulls[0]!, patch)],
    }) }) }),
    insert: (table: object) => ({ values: (row: typeof fixture.pulls[number]) => ({
      onConflictDoNothing: () => {
        expect(table).toBe(dailyReceiptsTable);
        expect(fixture.assigned).toBe(false);
        Object.assign(fixture.receipt, row);
        fixture.assigned = true;
      },
      onConflictDoUpdate: ({ set }: { set: object }) => ({ returning: () => {
        expect(table).toBe(dailyPullsTable);
        if (!fixture.pulls.length) fixture.pulls.push({ ...row, createdAt: new Date() });
        Object.assign(fixture.pulls[0]!, set);
        return fixture.pulls;
      } }),
    }) }),
  };
  return { db: { transaction: (run: (client: typeof tx) => unknown) => run(tx) },
    dailyReceiptsTable, dailyPullsTable, historyClearsTable };
});

const date = "2026-12-11";
const before = date + "T23:59:59.000Z";
const midnight = "2026-12-12T00:00:00.000Z";
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(before));
  fixture.pulls.length = fixture.clears.length = 0;
  fixture.assigned = true;
  fixture.receipt.assignedCardId = "0-fool";
  fixture.receipt.openedAt = null;
  fixture.receipt.historyExcluded = false;
});
afterEach(() => { vi.useRealTimers(); });

function request(method: string, body: object = {}, url = "/daily-pull") {
  const router = url.startsWith("/daily-pull") ? history : receipts;
  const today = new Date().toISOString().slice(0, 10);
  const requested = today === date ? { date } : { date: today, historyDate: date };
  const req = { method, url, deviceSession: { ownerId: "owner", id: "test", expiresAt: new Date() },
    body: { anonId: "owner", featureType: "daily-card", ...requested, dailyKey: date, ...body } } as Request;
  return new Promise<{ status: number; data: unknown }>((resolve, reject) => {
    let status = 200;
    const res = { status(code: number) { status = code; return this; },
      json(data: unknown) { resolve({ status, data }); } } as Response;
    router(req, res, reject);
  });
}

it("isolates historical reads and writes and rejects missing or non-historical dates", async () => {
  const route = "/daily-pull/history";
  await request("PATCH", { note: "Original" });
  for (const historyDate of [undefined, date, "2026-12-12"]) {
    for (const method of ["POST", "PATCH"]) {
      expect((await request(method, { historyDate, note: "Wrong day" }, route)).status).toBe(400);
    }
  }
  expect(fixture.pulls).toMatchObject([{ note: "Original" }]);
  vi.setSystemTime(new Date(midnight));
  expect(await request("POST", {}, route)).toMatchObject({ status: 200, data: { pullDate: date, note: "Original" } });
  expect(await request("PATCH", { note: "Earlier" }, route)).toMatchObject({
    status: 200, data: { pullDate: date, note: "Earlier", noteOnly: true },
  });
  expect(fixture.receipt.openedAt).toBeNull();
});

it("reads, edits and clears a confirmed note after UTC midnight without disclosing the sealed card", async () => {
  expect((await request("PATCH", { note: "Saved" })).status).toBe(200);
  vi.setSystemTime(new Date(midnight));
  const read = (note: string) => ({ status: 200, data: {
    anonId: "owner", pullDate: date, createdAt: before, isFlipped: false, noteOnly: true, note,
  } });
  expect(await request("POST")).toEqual(read("Saved"));
  for (const note of ["Edited", ""]) {
    expect(await request("PATCH", { note })).toEqual(read(note));
    expect(await request("POST")).toEqual(read(note));
  }
  expect(fixture.receipt.openedAt).toBeNull();
  expect(fixture.pulls).toMatchObject([{ isFlipped: false, note: "" }]);
});

it("accepts a retry at midnight when the original save response was lost", async () => {
  const draft = { note: "Just before midnight", editedAt: before };
  await request("PATCH", draft);
  vi.setSystemTime(new Date(midnight));
  const retried = await request("PATCH", draft);
  expect(retried).toEqual({ status: 200, data: {
    anonId: "owner", pullDate: date, createdAt: before, isFlipped: false, noteOnly: true, note: draft.note,
  } });
  expect(await request("POST")).toEqual(retried);
  expect(fixture.pulls).toHaveLength(1);
  expect(fixture.receipt.openedAt).toBeNull();
});

it.each(["2026-12-10T23:58:00Z", "2026-12-12T00:02:00Z"])(
  "shares the same open across both names and routes for an adjacent local date at %s", async clock => {
    vi.setSystemTime(new Date(clock));
    const current = { date, historyDate: undefined };
    expect(await request("POST", current)).toMatchObject({ status: 200, data: { pullDate: date, isFlipped: false } });
    const opened = await request("PATCH", { featureType: "daily-tarot" }, "/daily-receipts/open");
    const data = { id: "receipt", dailyKey: date, assignedCardId: "0-fool", openedAt: new Date(clock).toISOString() };
    expect(opened).toMatchObject({ status: 200, data });
    vi.advanceTimersByTime(1000);
    expect(await request("PATCH", {}, "/daily-receipts/open")).toMatchObject({ status: 200, data });
    expect(await request("POST", {}, "/daily-receipts/get-or-create")).toMatchObject({ status: 200, data });
    expect(await request("POST", current)).toMatchObject({ status: 200, data: { pullDate: date, isFlipped: true, cardId: "0-fool" } });
    expect(fixture.pulls).toHaveLength(1);
  },
);

it("blocks an archived reveal and refuses active days outside the UTC window even with a note", async () => {
  await request("PATCH", { note: "Saved" });
  vi.setSystemTime(new Date(midnight));
  expect(await request("PATCH", { isFlipped: true, note: "Overwrite" })).toMatchObject({
    status: 409, data: { code: "DAILY_READING_NOT_AVAILABLE" },
  });
  vi.setSystemTime(new Date("2026-12-13T00:00:00Z"));
  for (const response of [
    await request("PATCH", { date, historyDate: undefined, isFlipped: true, note: "Overwrite" }),
    await request("POST", {}, "/daily-receipts/get-or-create"),
    await request("PATCH", {}, "/daily-receipts/open"),
    await request("POST", { assignedCardId: "0-fool", openedAt: before }, "/daily-receipts/sync"),
  ]) expect(response).toMatchObject({ status: 409, data: { code: "DAILY_READING_NOT_AVAILABLE" } });
  expect(fixture.receipt.openedAt).toBeNull();
  expect(fixture.pulls).toMatchObject([{ isFlipped: false, note: "Saved" }]);
});

it("never creates a historical assignment or adds a first note to an expired sealed assignment", async () => {
  fixture.assigned = false;
  vi.setSystemTime(new Date(midnight));
  expect((await request("POST")).status).toBe(404);
  expect((await request("PATCH", { note: "Late" })).status).toBe(404);
  expect(fixture.pulls).toHaveLength(0);
  fixture.assigned = true;
  vi.setSystemTime(new Date(before));
  await request("POST");
  vi.setSystemTime(new Date(midnight));
  expect((await request("POST")).status).toBe(409);
  expect((await request("PATCH", { note: "Late" })).status).toBe(409);
  expect(fixture.pulls[0]?.note).toBeNull();
});

it("respects deletion and allows only deliberate edits of a note saved after clearing history", async () => {
  fixture.receipt.historyExcluded = true;
  const clearedAt = date + "T23:59:58.000Z";
  fixture.clears.push({ throughDay: date, clearedAt: new Date(clearedAt) });
  expect((await request("PATCH", { note: "New", editedAt: before })).status).toBe(200);
  vi.setSystemTime(new Date(midnight));
  expect(await request("POST")).toMatchObject({ status: 200, data: { noteOnly: true, note: "New" } });
  expect(await request("PATCH", { note: "Stale", editedAt: clearedAt })).toMatchObject({
    status: 404, data: { code: "DAILY_HISTORY_CLEARED" },
  });
  expect(await request("PATCH", { note: "Newer", editedAt: midnight })).toMatchObject({
    status: 200, data: { noteOnly: true, note: "Newer" },
  });
  fixture.pulls.length = 0;
  expect((await request("POST")).status).toBe(409);
  expect((await request("PATCH", { note: "Late", editedAt: midnight })).status).toBe(409);
  expect(fixture.pulls).toHaveLength(0);
});

it("preserves a past opened reading", async () => {
  const opened = await request("PATCH", { isFlipped: true, note: "Saved" });
  expect(opened).toMatchObject({ status: 200, data: { cardId: "0-fool", isFlipped: true, note: "Saved" } });
  vi.setSystemTime(new Date(midnight));
  expect(await request("POST")).toEqual(opened);
});

it("restores an older flipped pull without a receipt instead of drawing another card", async () => {
  fixture.assigned = false;
  fixture.pulls.push({ cardId: "17-star", note: "A note", isFlipped: true, createdAt: new Date(before) });
  vi.setSystemTime(new Date(midnight));
  const data = { dailyKey: date, assignedCardId: "17-star", openedAt: before };
  expect(await request("POST", {}, "/daily-receipts/get-or-create")).toMatchObject({ status: 200, data });
  expect(await request("PATCH", {}, "/daily-receipts/open")).toMatchObject({ status: 200, data });
  expect(fixture.pulls).toMatchObject([{ cardId: "17-star", isFlipped: true, note: "A note" }]);
});
