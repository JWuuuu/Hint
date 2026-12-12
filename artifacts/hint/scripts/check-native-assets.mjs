import { JSDOM } from "jsdom";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { resolve, relative, sep } from "node:path";

function files(root, directory = root) {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) return files(root, path);
    if (!entry.isFile()) throw Error("Unexpected link or special file in the app bundle.");
    const content = readFileSync(path);
    return [{ path: relative(root, path).split(sep).join("/"), bytes: content.length, hash: createHash("sha256").update(content).digest("hex") }];
  });
}
// A byte-for-byte copy can still open to a blank screen if the build
// lost an entry file before Capacitor copied it.
const root = resolve(process.argv[2] || "dist/public");
const web = files(root);
const webFiles = new Map(web.map(row => [row.path, row]));
const html = readFileSync(resolve(root, "index.html"), "utf8");
const document = JSDOM.fragment(html);
const scripts = [...document.querySelectorAll("script[src]")];
const styles = [...document.querySelectorAll('link[rel~="stylesheet"]')];
function bundled(url, extension) {
  if (!url || url.startsWith("//") || url.includes("\\")) return false;
  const path = url.replace(/^\.?\//, "").split(/[?#]/)[0];
  return path.endsWith(extension) && webFiles.get(path)?.bytes > 0;
}
if (!scripts.length || !scripts.every(script => bundled(script.getAttribute("src"), ".js")) ||
    !styles.every(link => bundled(link.getAttribute("href"), ".css"))) {
  console.error("The web entry page requires a bundled script and all referenced scripts and stylesheets.");
  process.exit(1);
}
const nativeRoot = resolve(process.argv[3] || "ios/App/App/public");
const native = new Map(files(nativeRoot).map(row => [row.path, row]));
const mismatches = web.filter(row => native.get(row.path)?.hash !== row.hash);
const extras = [...native.values()].filter(row => !webFiles.has(row.path) &&
  !(row.bytes === 0 && ["cordova.js", "cordova_plugins.js"].includes(row.path)));
if (mismatches.length || extras.length) {
  console.error(`Native assets differ from verified web output: ${mismatches.length} changed/missing, ${extras.length} stale.`);
  process.exit(1);
}
console.log(JSON.stringify({ webFiles: web.length, sha256: createHash("sha256").update(JSON.stringify(web.sort((a,b) => a.path.localeCompare(b.path)))).digest("hex"), nativeAssetsMatch: true }));
