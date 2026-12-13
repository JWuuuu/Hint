import { afterEach, expect, it, vi } from "vitest";
import { takeBudget } from "./durableBudget";

const client = vi.hoisted(() => ({ query: vi.fn(), release: vi.fn() }));
vi.mock("@workspace/db", () => ({ pool: { connect: async () => client } }));
afterEach(() => vi.resetAllMocks());

const rules = ["recovery:global", "recovery:ip:fixture", "recovery:device:fixture"]
  .map(key => ({ key, limit: 3, windowMs: 3_600_000 }));

it.each([false, true])("reserves only the requested rows and rolls back on a ceiling refusal (%s)", async full => {
  const keys: string[] = [];
  client.query.mockImplementation(async (sql: string, args: unknown[]) => {
    if (sql.includes("extract(epoch")) return { rows: [{ ms: 3_599_900 }] };
    if (sql.includes("INSERT INTO request_budgets")) {
      expect(sql).toContain("WHERE request_budgets.used < $4");
      expect(args[3]).toBe(3);
      keys.push(String(args[0]));
      return { rowCount: full && args[0] === "recovery:global" ? 0 : 1 };
    }
    return { rows: [] };
  });
  if (full) await expect(takeBudget(rules)).rejects.toMatchObject({ retryAfter: 1 });
  else expect(await takeBudget(rules)).toBeNull();
  expect(keys).toEqual(["recovery:device:fixture", "recovery:ip:fixture", "recovery:global"]);
  const operations = client.query.mock.calls.map(([sql]) => sql).join(" ");
  expect(operations).not.toMatch(/advisory|LOCK TABLE|provider_leases/);
  expect(operations).toContain("SKIP LOCKED");
  expect(client.query).toHaveBeenLastCalledWith(full ? "ROLLBACK" : "COMMIT");
  expect(client.release).toHaveBeenCalledOnce();
});
