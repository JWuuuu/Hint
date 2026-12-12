import { expect, it, vi } from "vitest";
import app from "../app";
import { takeBudget, BudgetExceeded } from "../lib/durableBudget";

vi.mock("@workspace/db", () => ({ pool: {} }));
vi.mock("../routes", async () => import("./deviceSessions"));
vi.mock("../lib/durableBudget", async original => ({
  ...await original<typeof import("../lib/durableBudget")>(),
  takeBudget: vi.fn(),
}));

it("lets the mobile invite screen read the enrollment retry time", async () => {
  vi.mocked(takeBudget).mockRejectedValueOnce(new BudgetExceeded(17));
  const server = app.listen(0, "127.0.0.1");
  try {
    await new Promise<void>(resolve => server.once("listening", resolve));
    const { port } = server.address() as { port: number };
    const response = await fetch(`http://127.0.0.1:${port}/api/device-sessions`, {
      method: "POST", headers: { Origin: "capacitor://localhost", "Content-Type": "application/json" },
      body: JSON.stringify({ inviteCode: "ABCD-EFGH" }),
    });
    expect(response.status).toBe(429);
    expect(response.headers.get("access-control-allow-origin")).toBe("capacitor://localhost");
    expect(response.headers.get("access-control-expose-headers")).toContain("Retry-After");
    expect(response.headers.get("retry-after")).toBe("17");
  } finally {
    server.closeAllConnections();
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
});
