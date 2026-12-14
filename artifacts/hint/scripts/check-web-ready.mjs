import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { checkReceiptLinks } from "./check-receipt-links.mjs";

const root = resolve(import.meta.dirname, "../../..");
const associationPath = "/.well-known/apple-app-site-association";
const config = {
  teamId: "6KG75NA257",
  app: new URL("https://www.mydailyhint.com"),
  download: new URL("https://www.mydailyhint.com/download"),
};

// Check the two explicit routes in this project. The live check covers the edge.
export function checkWebBuild(host, read) {
  if (host.outputDirectory !== "artifacts/hint/dist/public") throw Error("Wrong website output directory");
  const fallback = host.rewrites.findIndex(rule => rule.source === "/:path*");
  if (fallback < 0) throw Error("Missing website fallback");
  const routes = host.rewrites.slice(0, fallback);
  function requireRoute(source, destination) {
    if (routes.find(rule => rule.source === source)?.destination !== destination) {
      throw Error("Missing or shadowed rewrite for " + source);
    }
  }
  requireRoute(associationPath, "/apple-app-site-association.json");
  requireRoute("/download", "/download.html");
  const types = host.headers.filter(rule => rule.source === associationPath)
    .flatMap(rule => rule.headers).filter(header => header.key.toLowerCase() === "content-type");
  if (types.length !== 1 || types[0].value.split(";")[0].trim().toLowerCase() !== "application/json") {
    throw Error("The association needs a JSON content type on its extensionless URL");
  }
  const bytes = read("apple-app-site-association.json");
  if (read(associationPath.slice(1)) !== bytes) throw Error("Association files differ");
  const landing = read("download.html");
  checkReceiptLinks(JSON.parse(bytes), landing, config);
  const entry = landing.match(/<script\b[^>]*\btype="module"[^>]*\bsrc="\/(assets\/[\w.-]+\.js)"/)?.[1];
  if (!entry || !read(entry).trim()) throw Error("Missing download page script");
}

if (import.meta.main) {
  const host = JSON.parse(readFileSync(resolve(root, "vercel.json"), "utf8"));
  checkWebBuild(host, name => readFileSync(resolve(root, "artifacts/hint/dist/public", name), "utf8"));
  console.log("Local web build passed. Both routes, JSON header, Apple app ID, link paths and download script checked.");
}
