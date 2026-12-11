import assert from "node:assert/strict";
import { test } from "node:test";
import { checkMobileService } from "./check-mobile-service.mjs";

const origin = "https://api.mydailyhint.com";
const config = () => ({ VITE_API_BASE_URL: origin });
const run = request => checkMobileService(["--live"], request, config);

test("requires a single explicit live flag before reading settings or making requests", async () => {
  let calls = 0;
  const unexpected = () => { calls++; };
  for (const args of [[], ["--help"], ["--live", "--other"]]) {
    await assert.rejects(checkMobileService(args, unexpected, unexpected), /No requests sent/);
  }
  assert.equal(calls, 0);
});

test("rejects malformed or private configuration without printing its values", async () => {
  let calls = 0;
  for (const value of [undefined, "http://localhost", "https://127.0.0.1", "https://name:secret@host.com", origin + "/admin", origin + "?key=secret"]) {
    await assert.rejects(checkMobileService(["--live"], () => { calls++; }, () => ({ VITE_API_BASE_URL: value })),
      error => error.message.includes("No requests sent") && !error.message.includes("secret"));
  }
  assert.equal(calls, 0);
});

test("only checks the two public endpoints once each, without credentials or redirects", async () => {
  const calls = [];
  const results = await run(async (url, options) => {
    calls.push({ url, options });
    return Response.json({ status: url.endsWith("/readyz") ? "ready" : "ok" });
  });
  assert.deepEqual(calls.map(call => call.url), [origin + "/api/readyz", origin + "/api/healthz"]);
  for (const { options } of calls) {
    const { signal, ...rest } = options;
    assert.ok(signal instanceof AbortSignal);
    assert.deepEqual(rest, { method: "GET", redirect: "manual", credentials: "omit", cache: "no-store" });
  }
  assert.ok(results.every(result => result.ok && result.ms >= 0));
});

test("a running process can report unavailable readiness", async () => {
  const results = await run(async url => url.endsWith("/readyz")
    ? Response.json({ status: "unavailable" }, { status: 503 }) : Response.json({ status: "ok" }));
  assert.deepEqual(results.map(result => result.ok), [false, true]);
  assert.equal(results[0].detail, "HTTP 503");
});

test("does not retry or disclose response content, locations or network errors", async () => {
  for (const [reply, expected] of [
    [() => Response.redirect(origin + "/secret"), "HTTP 302"],
    [() => Response.json({ status: "secret" }), "unexpected status"],
    [() => new Response("<html>secret</html>"), "invalid JSON"],
    [() => { throw new Error("secret"); }, "connection failed"],
    [() => { throw new DOMException("secret", "TimeoutError"); }, "timeout"],
  ]) {
    let calls = 0;
    const results = await run(async () => { calls++; return reply(); });
    assert.equal(calls, 2);
    assert.ok(results.every(result => !result.ok && result.detail === expected));
    assert.doesNotMatch(JSON.stringify(results), /secret/);
  }
});
