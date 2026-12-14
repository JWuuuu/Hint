import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { checkIosPermissions } from "./ios-permissions.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const staticOnly = process.argv.includes("--static");
const shouldBuild = process.argv.includes("--build");

if (!staticOnly && !shouldBuild) {
  console.error("Usage: node scripts/check-ios-release.mjs --static|--build");
  process.exit(1);
}

const failures = [];

function read(relativePath) {
  const path = resolve(root, relativePath);
  if (!existsSync(path)) {
    failures.push(`Missing ${relativePath}`);
    return "";
  }
  return readFileSync(path, "utf8");
}

function requireText(relativePath, text, label) {
  const source = read(relativePath);
  if (!source.includes(text)) failures.push(`${label} is missing from ${relativePath}`);
}

const capacitorConfig = JSON.parse(read("capacitor.config.json") || "{}");
if (capacitorConfig.appId !== "com.mydailyhint.app") {
  failures.push("capacitor.config.json must use the Hint iOS bundle identifier");
}
if (capacitorConfig.webDir !== "dist/public") {
  failures.push("capacitor.config.json must point iOS at dist/public");
}

failures.push(...checkIosPermissions(root, read));
requireText("ios/App/App/HintPhotoLibraryPlugin.swift", "PHPhotoLibrary.requestAuthorization(for: .addOnly)", "Add-only receipt permission");
requireText("ios/App/App/HintSpeechRecognitionPlugin.swift", "registerPluginInstance(HintPhotoLibraryPlugin())", "Photo plugin registration");
requireText("ios/App/App.xcodeproj/project.pbxproj", "HintPhotoLibraryPlugin.swift in Sources", "Photo plugin build membership");
requireText("ios/App/App/HintSpeechRecognitionPlugin.swift", "SFSpeechRecognizer", "Native speech recognition");
requireText("ios/App/App/HintSpeechRecognitionPlugin.swift", "AVAudioEngine", "Native microphone capture");
requireText("ios/App/App/HintSpeechRecognitionPlugin.swift", "format.sampleRate > 0", "Microphone format guard");
requireText("ios/App/App/HintSpeechRecognitionPlugin.swift", "DispatchQueue.main.async", "Main-thread speech callbacks");
requireText("ios/App/App/HintSpeechRecognitionPlugin.swift", "didEnterBackgroundNotification", "Background recording cleanup");
requireText("ios/App/App/HintSpeechRecognitionPlugin.swift", "interruptionNotification", "Audio interruption cleanup");
requireText("ios/App/App/Base.lproj/Main.storyboard", "HintBridgeViewController", "Custom Capacitor bridge");
// Main is still bundled, but the scene takes ownership of the prepared
// controller. Automatic storyboard loading would start a second WebView.
const info = read("ios/App/App/Info.plist").replace(/<!--[\s\S]*?-->/g, "");
if (/<key>(?:UIMainStoryboardFile|UISceneStoryboardFile)(?:~[^<]*)?<\/key>/.test(info)) {
  failures.push("Remove automatic Main storyboard loading. SceneDelegate supplies the app window.");
}
if (!/<key>UILaunchStoryboardName<\/key>\s*<string>LaunchScreen<\/string>/.test(info)) {
  failures.push("Keep LaunchScreen as the iOS launch storyboard.");
}
requireText("ios/App/App.xcodeproj/project.pbxproj", "Main.storyboard in Resources", "Bundled Main storyboard");
requireText("ios/App/App/SceneDelegate.swift", "UIWindow(windowScene:", "Scene window");
requireText("ios/App/App/SceneDelegate.swift", "SceneDelegateProxy.shared.scene(scene, willConnectTo:", "Cold launch links");
requireText("ios/App/App.xcodeproj/project.pbxproj", "HintSpeechRecognitionPlugin.swift in Sources", "Speech plugin build membership");
requireText("ios/App/App/HintDeviceCredentialPlugin.swift", "kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly", "Device-only Keychain credential protection");
requireText("ios/App/App/HintSpeechRecognitionPlugin.swift", "registerPluginInstance(HintDeviceCredentialPlugin())", "Credential plugin registration");
requireText("ios/App/App.xcodeproj/project.pbxproj", "HintDeviceCredentialPlugin.swift in Sources", "Credential plugin build membership");
const store = read("ios/App/App/HintRoomStorePlugin.swift").trim();
if (!store.startsWith("#if DEBUG") || !store.endsWith("#endif") || !store.includes("app.environment == .xcode")) {
  failures.push("Local StoreKit testing must remain debug-only and limited to Xcode.");
}
const product = JSON.parse(read("ios/App/NightGarden.storekit")).products[0];
if (product.type !== "NonConsumable" || !store.includes('"' + product.productID + '"')) {
  failures.push("Local StoreKit item must match the single-purchase room pack.");
}
requireText("ios/App/App.xcodeproj/project.pbxproj", "PrivacyInfo.xcprivacy in Resources", "Bundled privacy manifest");
requireText("ios/App/App/Hint.entitlements", "com.apple.developer.associated-domains", "Associated domains entitlement");
requireText("src/lib/mobile/deepLinks.ts", '"appUrlOpen"', "Universal-link handler");
requireText("package.json", '"@capacitor/app"', "Native app lifecycle dependency");
requireText("src/lib/mobile/appLifecycle.ts", '"appStateChange"', "Native app-state listener");
requireText("ios/App/CapApp-SPM/Package.swift", "CapacitorHaptics", "Native haptics package");
requireText("ios/App/CapApp-SPM/Package.swift", "CapacitorApp", "Native app lifecycle package");
requireText("ios/App/CapApp-SPM/Package.swift", "CapacitorShare", "Native share package");
requireText("ios/App/CapApp-SPM/Package.swift", "CapacitorFilesystem", "Receipt file package");
const deploymentTargets = [...read("ios/App/App.xcodeproj/project.pbxproj").matchAll(/IPHONEOS_DEPLOYMENT_TARGET\s*=\s*([\d.]+);/g)];
if (!deploymentTargets.length || deploymentTargets.some(([, value]) => {
  const [major, minor = 0] = value.split(".").map(Number);
  return major < 16 || (major === 16 && minor < 4);
})) failures.push("The Tailwind 4 interface requires every app deployment target to be iOS 16.4 or later");
// Both configurations must ship the same on-device app for iPhone and iPad.
const deviceFamilies = [...read("ios/App/App.xcodeproj/project.pbxproj").matchAll(/TARGETED_DEVICE_FAMILY\s*=\s*"?([\d, ]+)"?;/g)];
if (deviceFamilies.length < 2 || deviceFamilies.some(([, value]) => value.replaceAll(" ", "") !== "1,2")) {
  failures.push("Debug and Release must both target iPhone and iPad (TARGETED_DEVICE_FAMILY = 1,2)");
}
if (capacitorConfig.server?.url) failures.push("Hint must start from the local app bundle");
const capabilities = info.match(/<key>UIRequiredDeviceCapabilities<\/key>\s*<array>([\s\S]*?)<\/array>/)?.[1];
if (capabilities?.trim() !== "<string>arm64</string>") {
  failures.push("UIRequiredDeviceCapabilities must require arm64 only");
}
const orientations = read("ios/App/App/Info.plist").match(/<key>UISupportedInterfaceOrientations~ipad<\/key>\s*<array>([\s\S]*?)<\/array>/)?.[1] ?? "";
for (const mode of ["Portrait", "PortraitUpsideDown", "LandscapeLeft", "LandscapeRight"]) {
  if (!orientations.includes(`<string>UIInterfaceOrientation${mode}</string>`)) {
    failures.push(`Missing iPad orientation: ${mode}`);
  }
}
// Hint relies on system HTTPS and Keychain. Capacitor hashes a UUID with the system SHA-256 API.
if (!/<key>ITSAppUsesNonExemptEncryption<\/key>\s*<false\/>/.test(read("ios/App/App/Info.plist"))) {
  failures.push("Info.plist must declare ITSAppUsesNonExemptEncryption as false");
}

if (failures.length > 0) {
  console.error("iOS release source preflight failed:");
  failures.forEach((failure) => console.error(`- ${failure}`));
  process.exit(1);
}

console.log("iOS release source preflight passed.");
if (staticOnly) process.exit(0);

let associatedDomain;
try {
  const { resolveIosAssociatedDomain } = await import("./ios-build-config.mjs");
  associatedDomain = resolveIosAssociatedDomain(root);
} catch (error) {
  console.error(`iOS build configuration is blocked: ${error.message}`);
  process.exit(1);
}

function output(command, args) {
  try {
    return execFileSync(command, args, { encoding: "utf8" }).trim();
  } catch {
    return "";
  }
}

const developerPath = output("xcode-select", ["-p"]);
const xcodeVersion = output("xcodebuild", ["-version"]);
const simulatorSdk = output("xcrun", ["--sdk", "iphonesimulator", "--show-sdk-path"]);
const toolchainFailures = [];

if (!developerPath.includes(".app/Contents/Developer")) {
  toolchainFailures.push(`Full Xcode is not selected (current path: ${developerPath || "unavailable"})`);
}
if (!xcodeVersion) toolchainFailures.push("xcodebuild is unavailable");
if (!simulatorSdk) toolchainFailures.push("The iPhone Simulator SDK is unavailable");

if (toolchainFailures.length > 0) {
  console.error("iOS simulator validation is blocked:");
  toolchainFailures.forEach((failure) => console.error(`- ${failure}`));
  console.error("Install Xcode, select it with xcode-select, then rerun mobile:ios:check.");
  process.exit(2);
}

console.log(xcodeVersion.split("\n")[0]);
console.log(`iPhone Simulator SDK: ${simulatorSdk}`);

const build = spawnSync(
  "xcodebuild",
  [
    "-project",
    "ios/App/App.xcodeproj",
    "-scheme",
    "App",
    "-configuration",
    "Debug",
    "-destination",
    "generic/platform=iOS Simulator",
    "-derivedDataPath",
    "tmp/ios-derived-data",
    "CODE_SIGNING_ALLOWED=NO",
    `HINT_ASSOCIATED_DOMAIN=${associatedDomain}`,
    "build",
  ],
  { cwd: root, stdio: "inherit" },
);

if (build.status !== 0) {
  console.error("iOS Simulator build failed.");
  process.exit(build.status || 1);
}

// Check the app that will be handed off, including incremental Xcode builds.
const packaged = spawnSync(process.execPath, [
  "scripts/check-native-assets.mjs", "dist/public",
  "tmp/ios-derived-data/Build/Products/Debug-iphonesimulator/App.app/public",
], { cwd: root, stdio: "inherit" });
if (packaged.status !== 0) {
  console.error("The simulator app does not contain the verified web build.");
  process.exit(1);
}
console.log("iOS Simulator build passed.");
