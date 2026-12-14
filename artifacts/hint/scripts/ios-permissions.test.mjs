import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, globSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { checkIosPermissions } from "./ios-permissions.mjs";

const root = join(import.meta.dirname, "..");
const read = file => readFileSync(join(root, file), "utf8");
const info = "ios/App/App/Info.plist";

function checkEdit(path, edit) {
  return checkIosPermissions(root, file => file === path ? edit(read(file)) : read(file)).join("\n");
}

test("the checked-in app covers every permission in all five languages", () => {
  assert.deepEqual(checkIosPermissions(root, read), []);
});

test("the picker and native requests still require text if the key disappears from Info.plist", () => {
  for (const permission of ["Camera", "Microphone", "SpeechRecognition", "PhotoLibraryAdd"]) {
    const key = "NS" + permission + "UsageDescription";
    const errors = checkEdit(info, text => text.replace(key, "Removed"));
    assert.match(errors, new RegExp("Info.plist needs one nonempty " + key));
  }
});

test("a blank fallback, a commented translation and duplicate entries all fail", () => {
  assert.match(checkEdit(info, text => text.replace(/(<key>NSCameraUsageDescription<\/key>\s*<string>)[^<]+/, "$1  ")), /nonempty NSCamera/);
  assert.match(checkEdit("ios/App/App/ja.lproj/InfoPlist.strings", text => text.replace(/"NSMicrophone.*;/, "/* $& */")), /ja.lproj.*needs text for NSMicrophone/);
  assert.match(checkEdit("ios/App/App/es.lproj/InfoPlist.strings", text => text + text), /es.lproj.*repeats NSSpeech/);
});

test("the English fallback matches the localized prompt and other languages have their own text", () => {
  assert.match(checkEdit("ios/App/App/en.lproj/InfoPlist.strings", text => text.replace(/"NSCamera.*;/, '"NSCameraUsageDescription" = "Different.";')), /differs from Info.plist for NSCamera/);
  assert.match(checkEdit("ios/App/App/es.lproj/InfoPlist.strings", () => read("ios/App/App/en.lproj/InfoPlist.strings")), /still uses English for NSCamera/);
});

test("an additional usage key needs translations and a new authorization call needs review", () => {
  const key = "<key>NSContactsUsageDescription</key><string>Choose a contact.</string>";
  assert.match(checkEdit(info, text => text.replace("<dict>", "<dict>" + key)), /zh-Hans.lproj.*needs text for NSContacts/);
  const photo = "ios/App/App/HintPhotoLibraryPlugin.swift";
  assert.match(checkEdit(photo, text => text.replace(".addOnly", ".readWrite")), /permission review.*requestAuthorization/);
});

test("only the reviewed local reminder prompt can request alerts and sound", () => {
  const plugin = "ios/App/App/HintDailyReminderPlugin.swift";
  const request = "center.requestAuthorization(options: [.alert, .sound])";
  assert.match(checkEdit(plugin, text => text.replace(".alert, .sound", ".alert, .sound, .badge")), /permission review.*requestAuthorization/);
  assert.match(checkEdit(plugin, text => text + request), /permission review.*requestAuthorization/);
  assert.match(checkEdit("ios/App/App/HintPhotoLibraryPlugin.swift", text => text + request), /permission review.*requestAuthorization/);
});

function releaseFixture(t) {
  // Copy just the preflight inputs. Never change the checkout under test.
  const fixture = mkdtempSync(join(tmpdir(), "hint-ios-permissions-"));
  t.after(() => rmSync(fixture, { recursive: true, force: true }));
  function copy(file) {
    const to = join(fixture, file);
    mkdirSync(dirname(to), { recursive: true });
    copyFileSync(join(root, file), to);
  }
  const project = "ios/App/App.xcodeproj/project.pbxproj";
  const inputs = [
    "scripts/check-ios-release.mjs", "scripts/ios-permissions.mjs", "capacitor.config.json", "package.json",
    "src/lib/mobile/deepLinks.ts", "src/lib/mobile/appLifecycle.ts", project,
    "ios/App/NightGarden.storekit", "ios/App/CapApp-SPM/Package.swift", "ios/App/App/*.{swift,entitlements,plist,xcprivacy}",
    "ios/App/App/Base.lproj/Main.storyboard", "ios/App/App/*.lproj/InfoPlist.strings",
  ];
  for (const file of globSync(inputs, { cwd: root })) copy(file);
  const run = () => spawnSync(process.execPath, ["scripts/check-ios-release.mjs", "--static"], { cwd: fixture, encoding: "utf8" });
  const valid = run();
  assert.equal(valid.status, 0, valid.stderr);
  return { run, fixture, project, copy };
}

test("the release preflight keeps the launch screen but blocks a second Main controller", t => {
  const { run, fixture } = releaseFixture(t);
  for (const key of ["UIMainStoryboardFile", "UISceneStoryboardFile"]) {
    const automatic = read(info).replace("<dict>", `<dict><key>${key}</key><string>Main</string>`);
    writeFileSync(join(fixture, info), automatic);
    const duplicate = run();
    assert.equal(duplicate.status, 1);
    assert.match(duplicate.stderr, /Remove automatic Main storyboard loading/);
  }
  writeFileSync(join(fixture, info), read(info).replace("LaunchScreen", "Main"));
  const missing = run();
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /Keep LaunchScreen/);
});

test("the release preflight rejects a 32-bit device requirement", t => {
  const { run, fixture } = releaseFixture(t);
  writeFileSync(join(fixture, info), read(info).replace("<string>arm64</string>", "<string>armv7</string>"));
  const stale = run();
  assert.equal(stale.status, 1);
  assert.match(stale.stderr, /UIRequiredDeviceCapabilities.*arm64/);
});

test("the release preflight rejects an empty Korean receipt prompt", t => {
  const { run, fixture, project, copy } = releaseFixture(t);
  const ko = "ios/App/App/ko.lproj/InfoPlist.strings";
  writeFileSync(join(fixture, ko), read(ko).replace(/"NSPhotoLibraryAddUsageDescription".*;/, '"NSPhotoLibraryAddUsageDescription" = "  ";'));
  const blank = run();
  assert.equal(blank.status, 1);
  assert.match(blank.stderr, /ko.lproj.*needs text for NSPhotoLibraryAddUsageDescription/);

  if (process.platform === "darwin") {
    copy(ko);
    writeFileSync(join(fixture, project), read(project).replace(/^\s*\w+ \/\* ko \*\/,$/m, ""));
    const detached = run();
    assert.equal(detached.status, 1);
    assert.match(detached.stderr, /Missing App resource ko.lproj/);
  }
});
