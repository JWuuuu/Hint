"""Build a throwaway Simulator project around a freshly built mobile bundle."""

from pathlib import Path
import json
import shutil
import tempfile
import xml.etree.ElementTree as ET

HERE = Path(__file__).resolve().parent
HINT = HERE.parents[1]
ROOT = HINT.parents[1]
BUNDLE = "com.mydailyhint.explore1213"


def replace(text, old, new, count=1):
    if text.count(old) != count:
        raise ValueError(f"Check the iOS project before patching {old}")
    return text.replace(old, new)


def copy_app():
    # Preserve the relative depth of CapApp-SPM's paths to node_modules.
    (ROOT / "tmp").mkdir(exist_ok=True)
    folder = Path(tempfile.mkdtemp(prefix="explore-", dir=ROOT / "tmp"))
    ignore = shutil.ignore_patterns("public", "xcuserdata", ".build", "DerivedData")
    shutil.copytree(HINT / "ios", folder / "ios", ignore=ignore)
    app = folder / "ios/App"
    public = app / "App/public"
    shutil.copytree(HINT / "dist/public", public)
    entry = public / "index.html"
    observe = (HERE / "observe.js").read_text()
    entry.write_text(replace(entry.read_text(), "<head>", f"<head>\n<script>\n{observe}\n</script>"))
    config = json.loads((HINT / "capacitor.config.json").read_text())
    config["appId"] = BUNDLE
    config["packageClassList"] = ["AppPlugin", "FilesystemPlugin", "HapticsPlugin", "KeyboardPlugin", "SharePlugin"]
    (app / "App/capacitor.config.json").write_text(json.dumps(config))
    (app / "App/config.xml").write_text('<widget version="1.0.0" xmlns="http://www.w3.org/ns/widgets"><access origin="*"/></widget>')
    info = app / "App/Info.plist"
    info.write_text(info.read_text().replace("<string>Hint</string>", "<string>Hint Explore</string>"))
    # This file defines Hint’s Capacitor bridge controller. Only the copied host is instrumented.
    source = app / "App/HintSpeechRecognitionPlugin.swift"
    hook = "override func capacitorDidLoad() {"
    setup = r"""
        #if targetEnvironment(simulator)
        if let theme = ProcessInfo.processInfo.environment["EXPLORE_TEST_THEME"], ["light","dark"].contains(theme) {
            let test = WKUserScript(source: "window.exploreTheme='\(theme)'", injectionTime: .atDocumentStart, forMainFrameOnly: true)
            webView?.configuration.userContentController.addUserScript(test)
            webView?.configuration.userContentController.add(ExploreBridge(), name: "explore")
        }
        #endif
"""
    source.write_text(replace(source.read_text(), hook, hook + setup) + "\n" + (HERE / "ExploreBridge.swift").read_text())
    shutil.copy(HERE / "ExploreTests.swift", app)
    return app


def add_test_target(app):
    project = (app / "App.xcodeproj").rename(app / "ExploreUITests.xcodeproj")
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
                     BuildableName="ExploreTests.xctest", BlueprintName="ExploreTests",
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
    scheme.write(schemes / "Explore.xcscheme", encoding="utf-8", xml_declaration=True)
    return project


if __name__ == "__main__":
    print(add_test_target(copy_app()))
