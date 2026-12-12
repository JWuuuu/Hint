import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkHostedLinks } from "./check-receipt-links.mjs";

const read = name => JSON.parse(readFileSync(new URL(name, import.meta.url)));
const association = read("../public/.well-known/apple-app-site-association");
const config = { teamId: "6KG75NA257", app: new URL("https://www.mydailyhint.com"), download: new URL("https://www.mydailyhint.com/download") };
const html = body => new Response(body, { headers: { "content-type": "text/html; charset=utf-8" } });

test("public links are served before the website fallback", async () => {
  const rules = read("../../../vercel.json").rewrites;
  const beforeFallback = rules.slice(0, rules.findIndex(rule => rule.source === "/:path*"));
  assert.ok(beforeFallback.some(rule => rule.source === "/download" && rule.destination === "/download.html"));
  assert.ok(beforeFallback.some(rule => rule.source === "/.well-known/apple-app-site-association" && rule.destination === "/apple-app-site-association.json"));
  await checkHostedLinks(config, async (url, init) => {
    assert.equal(init.redirect, "error");
    assert.equal(init.credentials, "omit");
    return url.pathname === "/download" ? html('<main data-hint-download></main><script type="module"></script>') : Response.json(association);
  });
});

test("a website shell returning 200 cannot pass for either link", async () => {
  await assert.rejects(checkHostedLinks(config, async () => html("<nav>Hint</nav>")), /Unexpected response/);
  await assert.rejects(checkHostedLinks(config, async url => url.pathname === "/download" ? html("<nav>Hint</nav>") : Response.json(association)), /landing page/);
});
