import { resolve } from "node:path";
import { loadEnv } from "vite";
import { publicHttps } from "./release-config.mjs";

const app = resolve(import.meta.dirname, "..");
const timeout = 10_000; // Match the phone's enrollment deadline.
const checks = [["/api/readyz", "ready"], ["/api/healthz", "ok"]];

async function check(origin, path, expected, request, target) {
  const start = performance.now();
  const signal = AbortSignal.timeout(timeout);
  const result = (ok, detail) => ({ path, ok, detail, ms: Math.round(performance.now() - start) });
  try {
    const response = await request(origin + path, {
      method: "GET", redirect: "manual", credentials: "omit", cache: "no-store", signal,
    });
    if (response.status !== 200) {
      await response.body?.cancel();
      return result(false, `HTTP ${response.status}`);
    }
    const body = await response.json();
    if (body?.status !== expected) return result(false, "unexpected status");
    if (target && path === "/api/healthz") {
      const mismatch = ["build", "schema"].filter(key => response.headers.get("x-hint-" + key) !== target[key]);
      if (mismatch.length) return result(false, mismatch.join(" and ") + " mismatch");
    }
    return result(true, expected);
  } catch (error) {
    if (signal.aborted || error?.name === "TimeoutError") return result(false, "timeout");
    return result(false, error instanceof SyntaxError ? "invalid JSON" : "connection failed");
  }
}

export async function checkMobileService(args, request = fetch, readEnv = loadEnv, target) {
  if (args.length !== 1 || args[0] !== "--live") {
    throw new Error("No requests sent. Run node scripts/check-mobile-service.mjs --live to check public readiness and health.");
  }
  let origin;
  try {
    const env = readEnv("mobile", app, "VITE_API_BASE_URL");
    const url = publicHttps(env.VITE_API_BASE_URL, "VITE_API_BASE_URL");
    if (url.pathname !== "/" || url.search || url.hash) throw new Error();
    origin = url.origin;
  } catch {
    throw new Error("No requests sent. Check the mobile API configuration. A public HTTPS origin is required.");
  }
  // Start together so a health request cannot warm the server before the readiness check.
  return Promise.all(checks.map(([path, expected]) => check(origin, path, expected, request, target)));
}

if (import.meta.main) {
  try {
    const results = await checkMobileService(process.argv.slice(2));
    for (const { path, ok, detail, ms } of results) {
      console.log(`${ok ? "PASS" : "FAIL"} ${path} ${detail} (${ms} ms)`);
    }
    console.log("10 s per check. Enrollment, invite capacity and reading services were not tested.");
    if (!results.every(result => result.ok)) process.exitCode = 1;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
