"""Build a throwaway Simulator project around a freshly built mobile bundle."""

from pathlib import Path
import argparse
import json
import os
import subprocess
import shutil
import tempfile
import xml.etree.ElementTree as ET

HERE = Path(__file__).resolve().parent
HINT = HERE.parents[1]
ROOT = HINT.parents[1]
BUNDLE = "com.mydailyhint.audit1214"


def replace(text, old, new, count=1):
    if text.count(old) != count:
        raise ValueError(f"Check the iOS project before patching {old}")
    return text.replace(old, new)


FOCUS = ["welcome", "voice", "history", "question", "room", "pick", "reveal", "receipt", "share"]


def mobile_fixture(folder, focused):
    # Build with the normal mobile plugins and assets. Only the disposable
    # entry and microphone are replaced, so the run never prompts to record.
    # Preserve the depth expected by tsconfig and the local Swift package.
    mobile = folder
    for name in ("public", "mobile-tarot", "src"):
        shutil.copytree(HINT / name, mobile / name)
    for name in ("scripts", "mascot-library", "node_modules"):
        (mobile / name).symlink_to(HINT / name, target_is_directory=True)
    for name in ("vite.config.ts", "tsconfig.json", "index.html", "package.json"):
        shutil.copy(HINT / name, mobile)
    shutil.copy(HERE / "Walk.tsx", mobile / "src/main.tsx")
    (mobile / "src/lib/speechRecognition.ts").write_text("""
export async function startHintSpeechRecognition(options) {
    options.onStart?.()
    return { stop: async () => options.onEnd(), cancel: async () => {} }
}
""")
    env = dict(os.environ, VITE_API_BASE_URL="https://api.invalid",
               VITE_HINT_PUBLIC_URL="https://hint.invalid", VITE_HINT_DOWNLOAD_URL="https://hint.invalid/download")
    env.pop("VITE_AUDIT_SCREENS", None)
    if focused:
        env["VITE_AUDIT_SCREENS"] = ",".join(FOCUS)
    subprocess.run(["node", "node_modules/vite/bin/vite.js", "build", "--mode", "mobile"],
                   cwd=mobile, env=env, check=True)
    return mobile / "dist/public"


def copy_app(focused, swift_cache):
    # Preserve the relative depth of CapApp-SPM's paths to node_modules.
    (ROOT / "tmp").mkdir(exist_ok=True)
    folder = Path(tempfile.mkdtemp(prefix="audit-", dir=ROOT / "tmp"))
    ignore = shutil.ignore_patterns("public", "xcuserdata", ".build", "DerivedData")
    shutil.copytree(HINT / "ios", folder / "ios", ignore=ignore)
    app = folder / "ios/App"
    if swift_cache:
        # An offline cache contains the same Capacitor dependencies, with
        # the manifest's paths relative to the adjacent packages directory.
        manifest = Path("CapApp-SPM/Package.swift")
        shutil.copytree(swift_cache / "packages", app / "packages",
                        ignore=shutil.ignore_patterns(".build", ".swiftpm"))
        shutil.copy(swift_cache / manifest, app / manifest)
        lock = app / "App.xcodeproj/project.xcworkspace/xcshareddata/swiftpm/Package.resolved"
        lock.unlink(missing_ok=True)
    public = app / "App/public"
    shutil.copytree(mobile_fixture(folder, focused), public)
    entry = public / "index.html"
    observe = "const local=window.fetch.bind(window);window.fetch=(u,...a)=>/^(https?:|\\/api\\/)/.test(String(u?.url||u)) ? Promise.resolve(new Response('{}',{status:503})):local(u,...a)"
    entry.write_text(replace(entry.read_text(), "<head>", f"<head>\n<script>\n{observe}\n</script>"))
    config = json.loads((HINT / "capacitor.config.json").read_text())
    config["appId"] = BUNDLE
    config["packageClassList"] = ["AppPlugin", "FilesystemPlugin", "HapticsPlugin", "KeyboardPlugin", "SharePlugin"]
    (app / "App/capacitor.config.json").write_text(json.dumps(config))
    (app / "App/config.xml").write_text('<widget version="1.0.0" xmlns="http://www.w3.org/ns/widgets"><access origin="*"/></widget>')
    info = app / "App/Info.plist"
    info.write_text(info.read_text().replace("<string>Hint</string>", "<string>Hint Audit</string>"))
    # This file defines Hint’s Capacitor bridge controller. Only the copied host is instrumented.
    source = app / "App/HintSpeechRecognitionPlugin.swift"
    hook = "override func capacitorDidLoad() {"
    setup = r"""
        #if targetEnvironment(simulator)
        if let theme = ProcessInfo.processInfo.environment["AX_THEME"], ["bright","dark"].contains(theme) {
            let test = WKUserScript(source: "window.auditTheme='\(theme)'", injectionTime: .atDocumentStart, forMainFrameOnly: true)
            webView?.configuration.userContentController.addUserScript(test)
            webView?.configuration.userContentController.add(AuditBridge(), name: "audit")
        }
        #endif
"""
    source.write_text(replace(source.read_text(), hook, hook + setup) + "\n" + (HERE / "AuditBridge.swift").read_text())
    tests = (HERE / "AuditTests.swift").read_text()
    if focused:
        screens = next(line for line in tests.splitlines() if line.strip().startswith("let screens ="))
        tests = replace(tests, screens, "        let screens = " + json.dumps(FOCUS))
    (app / "AuditTests.swift").write_text(tests)
    return app


def add_test_target(app, device):
    project = (app / "App.xcodeproj").rename(app / f"HintAudit{device}.xcodeproj")
    file = project / "project.pbxproj"
    text = replace(file.read_text(), "com.mydailyhint.app", BUNDLE, 2)
    text = replace(text, "CODE_SIGN_ENTITLEMENTS = App/Hint.entitlements;", "SUPPORTED_PLATFORMS = iphonesimulator;", 2)
    # Only the temporary copy receives a UI test target and scheme.
    prefix = "FEED000000000000000000"
    host = "504EC3031FED79650016851F"
    objects = (HERE / "target.pbx").read_text().replace("@", prefix).replace("HOST_ID", host)
    text = replace(text, "objects = {", "objects = {\n" + objects)
    text = text.replace("children = (", "children = (\n" + prefix + "01,", 1)
    product = "504EC3041FED79650016851F /* App.app */,"
    text = replace(text, product, prefix + "02,\n" + product)
    text = replace(text, "targets = (", "targets = (\n" + prefix + "09,")
    attrs = f"{prefix}09 = {{ CreatedOnToolsVersion = 27.0; TestTargetID = {host}; }};"
    file.write_text(replace(text, "TargetAttributes = {", "TargetAttributes = {\n" + attrs))
    schemes = project / "xcshareddata/xcschemes"
    scheme = ET.parse(schemes / "App.xcscheme")
    root = scheme.getroot()
    for old in schemes.glob("*.xcscheme"):
        old.unlink()
    for item in root.iter("BuildableReference"):
        item.set("ReferencedContainer", f"container:{project.name}")
    reference = dict(BuildableIdentifier="primary", BlueprintIdentifier=prefix + "09",
                     BuildableName="AuditTests.xctest", BlueprintName="AuditTests",
                     ReferencedContainer=f"container:{project.name}")
    entry = ET.SubElement(root.find("BuildAction/BuildActionEntries"), "BuildActionEntry",
                          buildForTesting="YES", buildForRunning="NO", buildForProfiling="NO",
                          buildForArchiving="NO", buildForAnalyzing="NO")
    ET.SubElement(entry, "BuildableReference", reference)
    launch = root.find("LaunchAction")
    test = ET.Element("TestAction", buildConfiguration="Debug", shouldUseLaunchSchemeArgsEnv="YES",
                      selectedDebuggerIdentifier=launch.get("selectedDebuggerIdentifier"),
                      selectedLauncherIdentifier=launch.get("selectedLauncherIdentifier"))
    root.insert(1, test)
    suite = ET.SubElement(ET.SubElement(test, "Testables"), "TestableReference", skipped="NO", parallelizable="NO")
    ET.SubElement(suite, "BuildableReference", reference)
    scheme.write(schemes / "Audit.xcscheme", encoding="utf-8", xml_declaration=True)
    return project


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("device", choices=["SE", "Max", "Pad"])
    parser.add_argument("--focused", action="store_true")
    parser.add_argument("--swift-cache", type=Path, help="Local App folder with packages and CapApp-SPM")
    args = parser.parse_args()
    print(add_test_target(copy_app(args.focused, args.swift_cache), args.device))
