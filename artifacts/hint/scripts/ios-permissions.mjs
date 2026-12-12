import { execFileSync } from "node:child_process";
import { globSync } from "node:fs";
import { resolve } from "node:path";

const app = "ios/App/App";
const project = "ios/App/App.xcodeproj/project.pbxproj";
const locales = ["en", "zh-Hans", "es", "ja", "ko"];
const nativeRequests = [
  [/SFSpeechRecognizer\s*\.\s*requestAuthorization\b/g, "NSSpeechRecognitionUsageDescription"],
  [/\.requestRecordPermission\b/g, "NSMicrophoneUsageDescription"],
  [/PHPhotoLibrary\s*\.\s*requestAuthorization\s*\(\s*for:\s*\.addOnly\s*\)/g, "NSPhotoLibraryAddUsageDescription"],
];

function usedPermissions(root, read, failures) {
  // The profile image picker offers Take Photo. Recorded dictation can also
  // ask for the microphone through getUserMedia without a Swift request.
  const keys = new Set(["NSCameraUsageDescription", "NSMicrophoneUsageDescription"]);
  for (const file of globSync("**/*.swift", { cwd: resolve(root, app), exclude: ["public/**"] })) {
    let source = read(app + "/" + file).replace(/\/\/.*|\/\*[\s\S]*?\*\//g, "");
    // iOS supplies the notification prompt. Only the reminder's alert and sound
    // request has been reviewed. Extra options or calls still need review.
    if (file === "HintDailyReminderPlugin.swift" && source.includes("let center = UNUserNotificationCenter.current()")) {
      source = source.replace("center.requestAuthorization(options: [.alert, .sound])", "");
    }
    // Leave new permission requests visible until their purpose key is reviewed.
    for (const [request, key] of nativeRequests) {
      if (!source.match(request)) continue;
      keys.add(key);
      source = source.replaceAll(request, "");
    }
    for (const [call] of source.matchAll(/\.request\w*(?:Authorization|Access|Permission)\b/g)) {
      failures.push(file + " needs a permission review for " + call);
    }
  }
  return keys;
}

function checkResources(root, failures) {
  const files = [project, app + "/Info.plist", app + "/PrivacyInfo.xcprivacy",
    ...locales.map(locale => app + "/" + locale + ".lproj/InfoPlist.strings")];
  execFileSync("plutil", ["-lint", ...files], { cwd: root });

  // Follow App's resource references. A detached translation can still have a
  // file reference and a matching comment elsewhere in the project.
  const { objects, rootObject } = JSON.parse(execFileSync("plutil", ["-convert", "json", "-o", "-", project],
    { cwd: root, encoding: "utf8" }));
  const item = id => objects[id];
  const target = item(rootObject).targets.map(item).find(target => target.name === "App");
  const resources = target.buildPhases.map(item).filter(phase => phase.isa === "PBXResourcesBuildPhase")
    .flatMap(phase => phase.files.map(id => item(item(id).fileRef)));
  if (!resources.some(file => file.path === "PrivacyInfo.xcprivacy")) failures.push("Missing privacy manifest in App resources");
  const group = resources.find(file => file.name === "InfoPlist.strings" && file.isa === "PBXVariantGroup");
  const translations = group?.children.map(item) ?? [];
  for (const locale of locales) {
    const path = locale + ".lproj/InfoPlist.strings";
    if (!translations.some(file => file.name === locale && file.path === path)) failures.push("Missing App resource " + path);
  }
}

export function checkIosPermissions(root, read) {
  const failures = [];
  const keys = usedPermissions(root, read, failures);
  const info = read(app + "/Info.plist").replace(/<!--[\s\S]*?-->/g, "");
  for (const [, key] of info.matchAll(/<key>(NS\w+UsageDescription)<\/key>/g)) keys.add(key);

  // Keep this check runnable on Linux before the macOS packaging job.
  const projectText = read(project);
  if (!projectText.includes("InfoPlist.strings in Resources")) failures.push("Missing InfoPlist.strings in Resources");
  const fallback = new Map();
  for (const key of keys) {
    const entries = info.split("<key>" + key + "</key>");
    const value = entries[1]?.match(/^\s*<string>([^<]+)<\/string>/)?.[1].trim();
    if (entries.length !== 2 || !value) failures.push("Info.plist needs one nonempty " + key);
    fallback.set(key, value);
  }
  for (const locale of locales) {
    const path = locale + ".lproj/InfoPlist.strings";
    if (!projectText.includes(path)) failures.push("Missing project reference to " + path);
    const strings = read(app + "/" + path).replace(/\/\*[\s\S]*?\*\//g, "");
    const values = new Map();
    for (const [, key, value] of strings.matchAll(/^\s*"(NS\w+UsageDescription)"\s*=\s*"((?:\\.|[^"\\])*)"\s*;/gm)) {
      if (values.has(key)) failures.push(path + " repeats " + key);
      values.set(key, value.replace(/\\[nrt]/g, " ").trim());
    }
    for (const key of keys) {
      if (!values.get(key)) failures.push(path + " needs text for " + key);
      else if (locale === "en" && values.get(key) !== fallback.get(key)) failures.push(path + " differs from Info.plist for " + key);
      else if (locale !== "en" && values.get(key) === fallback.get(key)) failures.push(path + " still uses English for " + key);
    }
  }
  if (process.platform === "darwin" && failures.length === 0) {
    try {
      checkResources(root, failures);
    } catch (error) {
      failures.push("Cannot verify App resources: " + (error.stdout?.toString().trim() || error.message));
    }
  }
  return failures;
}
