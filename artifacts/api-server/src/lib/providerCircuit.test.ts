import { afterEach, assert, beforeEach, expect, it, vi } from "vitest";
import { astrologyCircuit, nasaCircuit, openaiCircuit, ProviderUnavailable } from "./providerCircuit";
import { withProviderSignal } from "./providerCancellation";

function deferred() {
  let resolve!: (value: string) => void;
  const promise = new Promise<string>(done => { resolve = done; });
  return { promise, resolve };
}

beforeEach(() => vi.useFakeTimers({ toFake: ["Date"] }));
afterEach(() => {
  openaiCircuit.reset();
  astrologyCircuit.reset();
  nasaCircuit.reset();
  vi.useRealTimers();
});

it("opens on three failures, ignores late results and permits one recovery probe", async () => {
  const slow = deferred();
  const old = openaiCircuit.run(() => slow.promise);
  const work = vi.fn().mockRejectedValue(new Error("private upstream data"));
  for (let i = 0; i < 3; i++) {
    await expect(openaiCircuit.run(work)).rejects.toMatchObject({ provider: "openai", status: 502 });
  }
  slow.resolve("late success");
  await old;
  await expect(openaiCircuit.run(work)).rejects.toMatchObject({ status: 503, retryAfter: 15 });
  await expect(nasaCircuit.run(async () => "live")).resolves.toBe("live");
  await expect(astrologyCircuit.run(async () => "live")).resolves.toBe("live");
  vi.setSystemTime(Date.now() + 15_000);
  const probe = deferred();
  const retry = openaiCircuit.run(() => probe.promise);
  await expect(openaiCircuit.run(work)).rejects.toMatchObject({ status: 503 });
  probe.resolve("recovered");
  await expect(retry).resolves.toBe("recovered");
  await expect(openaiCircuit.run(async () => "next")).resolves.toBe("next");
  expect(work).toHaveBeenCalledTimes(3);
});

it("uses upstream backoff, reopens on a failed probe and never leaks upstream details", async () => {
  const headers = new Headers({ "retry-after": "38" });
  const failed = vi.fn().mockRejectedValueOnce(Object.assign(new Error("private"), { status: 429, headers }))
    .mockRejectedValueOnce(new Error("private"));
  const result = await nasaCircuit.run(failed).catch(error => error);
  assert.instanceOf(result, ProviderUnavailable);
  expect(result).toMatchObject({ status: 429, retryAfter: 38 });
  expect(JSON.stringify(result) + result.message).not.toContain("private");
  vi.setSystemTime(Date.now() + 37_200);
  await expect(nasaCircuit.run(failed)).rejects.toMatchObject({ status: 503, retryAfter: 1 });
  vi.setSystemTime(Date.now() + 800);
  await expect(nasaCircuit.run(failed)).rejects.toMatchObject({ status: 502, retryAfter: 15 });
  await expect(nasaCircuit.run(failed)).rejects.toMatchObject({ status: 503 });
  expect(failed).toHaveBeenCalledTimes(2);
});

it("does not open for cancellations, user input errors or isolated failures", async () => {
  const badInput = vi.fn().mockRejectedValue({ status: 400 });
  for (let i = 0; i < 4; i++) {
    await expect(astrologyCircuit.run(badInput)).rejects.toMatchObject({ status: 502 });
    const controller = new AbortController();
    await expect(withProviderSignal(controller, () => astrologyCircuit.run(async () => {
      controller.abort();
      throw controller.signal.reason;
    }))).rejects.toMatchObject({ name: "AbortError" });
    await expect(astrologyCircuit.run(async () => { throw new Error("offline"); })).rejects.toMatchObject({ status: 502 });
    vi.setSystemTime(Date.now() + 31_000);
  }
  expect(badInput).toHaveBeenCalledTimes(4);
});
