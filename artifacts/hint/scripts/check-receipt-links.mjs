import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { loadEnv } from "vite";
import { validateReleaseConfig } from "./release-config.mjs";

export function checkReceiptLinks(association, landing, config) {
  const paths = [config.download.pathname, config.app.pathname.replace(/\/$/, "") + "/app/compatibility/invite/*"];
  const linked = association?.applinks?.details?.some(detail =>
    detail.appIDs?.includes(config.teamId + ".com.mydailyhint.app") &&
    paths.every(path => detail.components?.some(entry => entry["/"] === path && !entry.exclude)));
  if (!linked) throw Error("The iPhone association is missing the configured app or link paths.");
  if (!landing.includes("data-hint-download") || !landing.includes('type="module"')) {
    throw Error("The download address did not serve the Hint receipt landing page.");
  }
}

export async function checkHostedLinks(config, request = fetch) {
  async function get(url, type) {
    const reply = await request(url, { redirect: "error", credentials: "omit", cache: "no-store", signal: AbortSignal.timeout(10000) });
    if (reply.status !== 200 || reply.headers.get("content-type")?.split(";")[0] !== type) {
      throw Error("Unexpected response for " + url.pathname);
    }
    return reply;
  }
  const file = new URL("/.well-known/apple-app-site-association", config.app);
  const association = await (await get(file, "application/json")).json();
  const landing = await (await get(config.download, "text/html")).text();
  checkReceiptLinks(association, landing, config);
}

if (import.meta.main) {
  const app = resolve(import.meta.dirname, "..");
  const config = validateReleaseConfig({ ...loadEnv("mobile", app, ""), ...process.env });
  if (process.argv[2] === "--live") await checkHostedLinks(config);
  else {
    const read = name => readFileSync(resolve(app, "dist/public", name), "utf8");
    const association = read(".well-known/apple-app-site-association");
    if (association !== read("apple-app-site-association.json")) throw Error("Association files differ");
    checkReceiptLinks(JSON.parse(association), read("download.html"), config);
  }
  console.log("Receipt landing and iPhone association checks passed.");
}
