// Run from artifacts/hint. Inspect Rollup's actual import graph without
// shipping a build manifest or loading the interface in a browser.
import "./check-mobile-env.mjs";
import assert from "node:assert/strict";
import { statSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "vite";

const { output } = await build({ mode: "mobile", logLevel: "error" });
const scripts = output.filter(file => file.type === "chunk");
const chunks = new Map(scripts.map(chunk => [chunk.fileName, chunk]));
const path = name => resolve("dist/public", name);
const bytes = names => [...names].reduce((sum, name) => sum + statSync(path(name)).size, 0);
function script(suffix) {
  const chunk = scripts.find(file => file.facadeModuleId?.endsWith(suffix));
  assert.ok(chunk, `Missing separate mobile module for ${suffix}`);
  return chunk.fileName;
}
function dependencies(...roots) {
  const files = new Set();
  function add(name) {
    if (files.has(name)) return;
    const file = chunks.get(name);
    assert.ok(file, `Unbundled import ${name}`);
    files.add(name);
    file.imports.forEach(add);
  }
  roots.forEach(add);
  return files;
}

const entry = script("/index.html");
const renderer = script("/mascot-library/versions/v3.2/src/index.js");
const textures = script("/components/mascot/mobileHintAssets.ts");
const tester = script("/components/app/TesterInviteGate.tsx");
const crashDialog = script("/components/app/FailureReport.tsx");
// Rollup can emit a module shared by two dynamic imports without a facade.
function containingScript(suffix) {
  const chunk = scripts.find(file => file.moduleIds.some(id => id.endsWith(suffix)));
  assert.ok(chunk, `Missing mobile module for ${suffix}`);
  return chunk.fileName;
}
const reminders = containingScript("/components/app/ReminderSync.tsx");
const screenshots = containingScript("/modules/screenshot/ScreenshotHost.tsx");
const rooms = {
  today: script("/home/components/HomeDashboard.tsx"),
  daily: script("/features/DailyPullView.tsx"),
  tarot: script("/tarot/index.ts"),
  astrology: script("/features/AstrologyView.tsx"),
  ask: script("/ask/index.ts"),
  history: script("/readings/ReadingsView.tsx"),
  profile: script("/me/index.ts"),
};
const printer = script("/receipt-printer/ReceiptShareDialog.tsx");
const languages = ["en", "zh", "es", "ja", "ko"];
const locales = languages.map(code => script("hint-language-" + code));

for (const deferred of [...locales, renderer, textures, tester, printer, crashDialog, reminders, screenshots, ...Object.values(rooms)]) {
  assert.ok(!dependencies(entry).has(deferred), `Eager import from launch: ${deferred}`);
}
for (const room of Object.values(rooms)) {
  assert.ok(!dependencies(room).has(printer), `Printer imported by ${room}`);
}
assert.ok(!dependencies(rooms.tarot).has(rooms.astrology));
assert.ok(!dependencies(rooms.astrology).has(rooms.tarot));

// Include the iOS screenshot listener, first haptic and idle reminder and tester imports.
// Count shared dependencies only once. No room has been entered yet.
const welcome = [entry, renderer, textures, tester, reminders, screenshots,
  script("@capacitor/app/dist/esm/index.js"), script("@capacitor/haptics/dist/esm/index.js")];
const startup = {};
for (const [index, code] of languages.entries()) {
  const locale = locales[index];
  const files = dependencies(...welcome, locale);
  assert.deepEqual(locales.filter(name => files.has(name)), [locale]);
  for (const screen of [printer, crashDialog, ...Object.values(rooms)]) assert.ok(!files.has(screen), screen);
  for (const name of files) {
    const modules = Object.keys(chunks.get(name).modules);
    assert.ok(!modules.some(id => id.endsWith("/components/ui/dialog.tsx")), "Welcome loaded the dialog controls");
    assert.ok(!modules.some(id => id.endsWith("/hold/atmosphere/PointerContext.tsx")), "Welcome loaded the unused room light tracker");
  }
  const { default: pack } = await import(pathToFileURL(path(locale)).href);
  assert.ok(pack.messages["nav.today"] && pack.literals["Begin"], `Incomplete ${code} pack`);
  if (code !== "en") assert.ok(pack.aliases instanceof Map);
  startup[code] = bytes(files);
}
const sizes = { entry, renderer, textures, tester, reminders, screenshots, crashDialog, ...rooms, printer };
console.log(JSON.stringify({
  chunkBytes: Object.fromEntries(Object.entries(sizes).map(([key, file]) => [key, bytes([file])])),
  welcomeScriptBytes: startup,
  // Vite emits the receipt PNG worker as an asset rather than a Rollup chunk.
  allScriptBytes: bytes(output.filter(file => file.fileName.endsWith(".js")).map(file => file.fileName)),
}, null, 2));
