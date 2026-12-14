import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const ios = join(import.meta.dirname, "../ios/App");
const source = join(ios, "App/Info.plist");

function fixture(t) {
  const directory = mkdtempSync(join(tmpdir(), "Hint archive "));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  let count = 0;
  async function generate(settings = {}) {
    const output = join(directory, "Info-" + ++count + ".plist");
    const env = {
      ...process.env,
      ACTION: "install",
      CONFIGURATION: "Release",
      PLATFORM_NAME: "iphoneos",
      CURRENT_PROJECT_VERSION: "2",
      PRODUCT_BUNDLE_IDENTIFIER: "com.mydailyhint.app",
      HINT_ARCHIVE_BUILD_DIR: directory,
      HINT_ARCHIVE_BUILD_NUMBER: "",
      SCRIPT_INPUT_FILE_0: source,
      SCRIPT_OUTPUT_FILE_0: output,
      ...settings,
    };
    await run("python3", [join(ios, "archive-info.py")], { env });
    const text = readFileSync(output, "utf8");
    assert.match(text, /<key>UIRequiredDeviceCapabilities<\/key>\s*<array>\s*<string>arm64<\/string>/);
    return text.match(/<key>CFBundleVersion<\/key>\s*<string>([^<]+)<\/string>/)[1];
  }
  return { generate, directory };
}

test("each archive advances the build without touching the checked-in Info.plist", async t => {
  const { generate } = fixture(t);
  const before = readFileSync(source, "utf8");
  assert.equal(await generate(), "3");
  for (const settings of [{ ACTION: "build" }, { CONFIGURATION: "Debug" }, { PLATFORM_NAME: "iphonesimulator" }]) {
    assert.equal(await generate(settings), "$(CURRENT_PROJECT_VERSION)");
  }
  assert.equal(await generate(), "4");
  assert.equal(readFileSync(source, "utf8"), before);
});

test("respect a higher reserved build and reject a duplicate, downgrade or malformed reservation", async t => {
  const { generate } = fixture(t);
  assert.equal(await generate({ HINT_ARCHIVE_BUILD_NUMBER: "10" }), "10");
  for (const value of ["10", "8", "0", "01", "1.0", "alpha"]) {
    await assert.rejects(generate({ HINT_ARCHIVE_BUILD_NUMBER: value }), /ValueError/);
  }
  assert.equal(await generate(), "11");
  assert.equal(await generate({ CURRENT_PROJECT_VERSION: "12" }), "13");
});

test("a damaged counter cannot silently start the sequence again", async t => {
  const { generate, directory } = fixture(t);
  writeFileSync(join(directory, "com.mydailyhint.app"), "damaged");
  await assert.rejects(generate(), /positive integer/);
});

test("simultaneous archives receive different numbers", async t => {
  const { generate } = fixture(t);
  const numbers = await Promise.all(Array.from({ length: 5 }, () => generate()));
  assert.deepEqual(numbers.sort(), ["3", "4", "5", "6", "7"]);
});
