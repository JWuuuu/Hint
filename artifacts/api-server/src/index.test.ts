import { EventEmitter } from "node:events";
import { expect, it, vi } from "vitest";

const log = vi.hoisted(() => ({ warn: vi.fn(), info: vi.fn(), error: vi.fn() }));
vi.mock("./lib/logger", () => ({ logger: log }));
vi.mock("./lib/env", () => ({ loadDotEnv: vi.fn() }));
vi.mock("./app", () => ({ default: { listen: vi.fn(() => ({})) } }));
vi.mock("@workspace/db", () => ({ pool: new EventEmitter() }));

it("keeps serving after an idle connection drops without recording the connection details", async () => {
  const { pool } = await import("@workspace/db");
  const signals = vi.spyOn(process, "once");
  try {
    await import("./index");
    const event = new Error("private connection details");
    expect(() => (pool as EventEmitter).emit("error", event)).not.toThrow();
    expect(log.warn).toHaveBeenCalledExactlyOnceWith(
      { build: "unknown", schema: "unknown" }, "Idle database connection lost",
    );
  } finally {
    for (const [signal, listener] of signals.mock.calls) {
      if (signal === "SIGTERM" || signal === "SIGINT") process.removeListener(signal, listener);
    }
    signals.mockRestore();
  }
});

it("does not echo a bad port or throw a startup stack into the logs", async () => {
  vi.resetModules();
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("PORT", "private-configuration");
  const exit = vi.spyOn(process, "exit").mockImplementation(() => { throw new Error("exited"); });
  try {
    await expect(import("./index")).rejects.toThrow("exited");
    expect(exit).toHaveBeenCalledWith(1);
    expect(log.error).toHaveBeenCalledExactlyOnceWith("Invalid API port");
  } finally {
    exit.mockRestore();
    vi.unstubAllEnvs();
    vi.resetModules();
  }
});
