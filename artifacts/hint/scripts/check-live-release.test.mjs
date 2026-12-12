import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkLiveRelease, schemaDigest } from "./check-live-release.mjs";

const build = "sha256:" + "a".repeat(64);
const origin = "https://www.mydailyhint.com";
const env = () => ({
  VITE_API_BASE_URL: "https://api.mydailyhint.com", VITE_HINT_PUBLIC_URL: origin,
  VITE_HINT_DOWNLOAD_URL: origin + "/download", HINT_ASSOCIATED_DOMAIN: "www.mydailyhint.com",
  HINT_APPLE_TEAM_ID: "6KG75NA257",
});
const association = JSON.parse(readFileSync(new URL("../public/.well-known/apple-app-site-association", import.meta.url)));
const html = text => new Response(text, { headers: { "content-type": "text/html" } });

function run({ artifact = build, schema = schemaDigest(), fallback = false } = {}) {
  return checkLiveRelease(["--live", build], async (url, options) => {
    assert.equal(options.credentials, "omit");
    const path = new URL(url).pathname;
    if (path === "/api/healthz") return Response.json({ status: "ok" }, {
      headers: { "X-Hint-Build": artifact, "X-Hint-Schema": schema },
    });
    if (path === "/api/readyz") return Response.json({ status: "ready" });
    if (path === "/download") return html('<main data-hint-download></main><script type="module"></script>');
    assert.equal(path, "/.well-known/apple-app-site-association");
    return fallback ? html("<nav>Hint</nav>") : Response.json(association);
  }, env);
}

test("the reviewed API, migration list and hosted links must all match", async () => {
  assert.deepEqual((await run()).map(row => row.ok), [true, true, true]);
  assert.equal((await run({ schema: "unknown" }))[1].detail, "schema mismatch");
  assert.equal((await run({ artifact: "unknown" }))[1].detail, "build mismatch");
  const results = await run({ artifact: "old", schema: "old", fallback: true });
  assert.deepEqual(results.map(row => row.ok), [true, false, false]);
  assert.equal(results[1].detail, "build and schema mismatch");
});

test("no live requests without an explicit flag and approved build digest", async () => {
  let calls = 0;
  for (const args of [[], ["--live"], ["--live", "unknown"], ["--test", build]]) {
    await assert.rejects(checkLiveRelease(args, () => { calls++; }, env), /approved API/);
  }
  assert.equal(calls, 0);
});
