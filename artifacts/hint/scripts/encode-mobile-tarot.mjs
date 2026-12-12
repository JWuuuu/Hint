// Run manually when the source artwork changes. Normal builds use checked-in files.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const source = resolve(import.meta.dirname, "../public/brand/tarot");
const output = resolve(import.meta.dirname, "../mobile-tarot");
const dailyBack = "07_Zodiac_Set_A_Detailed/11_Aquarius_Waterbearer_Teal_Gold.png";

function save(file, bytes) {
  const target = join(output, file);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, bytes);
}

for (const id of readdirSync(join(source, "card-backs"), { recursive: true })) {
  if (!id.endsWith(".png")) continue;
  const file = join(source, "card-backs", id);
  const png = readFileSync(file);
  const w = png.readUInt32BE(16), h = png.readUInt32BE(20);
  // Cover both dimensions without cropping. The single reveal peaks at
  // 132 × 218 × 1.035, and Daily uses up to 203 × 326, both at 3x.
  const daily = id.replaceAll("\\", "/") === dailyBack;
  const scale = Math.min(1, Math.max((daily ? 609 : 411) / w, (daily ? 978 : 678) / h));
  const size = `${Math.ceil(w * scale)}:${Math.ceil(h * scale)}`;
  const input = execFileSync("ffmpeg", [
    "-loglevel", "error", "-i", file, "-vf", `scale=${size}:flags=lanczos+accurate_rnd`,
    "-frames:v", "1", "-pix_fmt", "rgba", "-f", "image2pipe", "-c:v", "png", "-",
  ], { maxBuffer: 8 * 1024 * 1024 });
  save(join("card-backs", id.replace(/\.png$/, ".webp")), execFileSync("cwebp",
    ["-quiet", "-lossless", "-exact", "-m", "6", "-o", "-", "--", "-"],
    { input, maxBuffer: 8 * 1024 * 1024 }));
}

// Keep the legacy prints byte-identical. ImageIO decodes their progressive
// versions differently. The other three selectable decks already use WebP.
const classic = "decks/hint-classic/cards";
for (const file of readdirSync(join(source, classic))) {
  if (!file.endsWith(".jpg")) continue;
  const name = join(classic, file);
  save(name, execFileSync("jpegtran", ["-copy", "all", "-optimize", "-progressive", join(source, name)]));
}
