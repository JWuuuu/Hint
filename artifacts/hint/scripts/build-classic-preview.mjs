import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, readdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { build } from "vite";

if (!process.argv[2]) throw new Error("Pass the directory with the approved Classic manifest.");
const art = resolve(process.argv[2]);
const { cards } = JSON.parse(await readFile(join(art, "manifest.json"), "utf8"));
const classic = "brand/tarot/decks/hint-classic/cards";
const files = (await readdir(join("public", classic))).filter(name => name.endsWith(".jpg")).sort();
if (files.length !== 78 || !Array.isArray(cards) || cards.length !== files.length) {
  throw new Error("Expected exactly 78 Classic cards.");
}

const hash = data => createHash("sha256").update(data).digest("hex");
const faces = new Map();
const seen = new Set();
for (const name of files) {
  const card = cards.find(item => item.file + ".jpg" === name);
  if (card?.status !== "approved" || card.qa?.at(-1)?.verdict !== "pass") throw new Error("Missing approval for " + name);
  const data = await readFile(join(art, "final", name));
  const digest = hash(data);
  if (seen.has(digest) || data.readUInt16BE(0) !== 0xffd8 || !data.equals(await readFile(join(art, "composed", name)))) {
    throw new Error("Duplicate or changed Classic artwork for " + name);
  }
  seen.add(digest);
  faces.set(name, data);
}

// Keep preview assets and settings out of the normal build and archived deck.
await mkdir("dist", { recursive: true });
const outDir = await mkdtemp(resolve("dist/classic-preview-"));
await build({ mode: "mobile", define: { __HINT_CLASSIC_PREVIEW__: "true" }, build: { outDir } });
const target = join(outDir, "brand/tarot/decks/classic-remake/cards");
await mkdir(target, { recursive: true });
for (const [name, data] of faces) {
  await writeFile(join(target, name), data, { flag: "wx" });
  if (!data.equals(await readFile(join(target, name)))) throw new Error("Preview copy failed for " + name);
}
console.log("Verified all 78 approved faces in", outDir);
