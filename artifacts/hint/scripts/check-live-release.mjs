import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { loadEnv } from "vite";
import { checkMobileService } from "./check-mobile-service.mjs";
import { checkHostedLinks } from "./check-receipt-links.mjs";
import { validateReleaseConfig } from "./release-config.mjs";

const app = resolve(import.meta.dirname, "..");
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");

// Match the API's embedded migration list independently of what is running.
export function schemaDigest() {
  const directory = resolve(app, "../../lib/db/migrations");
  const files = readdirSync(directory).filter(name => /^\d.*\.sql$/.test(name)).sort();
  if (!files.length) throw Error("No database migrations found.");
  const rows = files.map(name => ({ name, sha256: sha256(readFileSync(resolve(directory, name))) }));
  return "sha256:" + sha256(JSON.stringify(rows));
}

export async function checkLiveRelease(args, request = fetch, readEnv = loadEnv) {
  // Pin the artifact built for deployment. A rebuild on another machine can
  // produce different source maps even when the Git revision is identical.
  if (args.length !== 2 || args[0] !== "--live" || !/^sha256:[a-f0-9]{64}$/.test(args[1])) {
    throw Error("Pass --live and the approved API artifact digest (sha256:…).");
  }
  const env = readEnv("mobile", app, ["VITE_", "HINT_"]);
  const config = validateReleaseConfig(env);
  if (config.api.pathname !== "/") throw Error("The API address must be an origin.");
  const target = { build: args[1], schema: schemaDigest() };
  const [api, links] = await Promise.all([
    checkMobileService(["--live"], request, () => env, target),
    checkHostedLinks(config, request).then(() => true, () => false),
  ]);
  return [...api, { path: "Apple association and download page", ok: links, detail: links ? "verified" : "unverified" }];
}

if (import.meta.main) {
  try {
    const results = await checkLiveRelease(process.argv.slice(2));
    for (const { path, ok, detail } of results) console.log(ok ? "PASS" : "FAIL", path, detail);
    if (results.some(result => !result.ok)) process.exitCode = 1;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
