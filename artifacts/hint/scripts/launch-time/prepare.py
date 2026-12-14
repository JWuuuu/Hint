"""Create a separate Release Simulator target for the welcome benchmark."""

import argparse
import json
from pathlib import Path
import re
import shutil
import tempfile

HERE = Path(__file__).resolve().parent
HINT = HERE.parents[1]
BUNDLE = "com.mydailyhint.lt1213"


def replace(text, source, replacement, count=1):
    if text.count(source) != count:
        raise ValueError(f"Expected {count} occurrence(s) of {source}")
    return text.replace(source, replacement)


def instrument_entry(public, version):
    html = public / "index.html"
    page = html.read_text()
    entry, = re.findall(r'type="module"[^>]*src="/assets/([\w.-]+)"', page)
    asset = public / "assets" / entry
    # Mark the real language and identity work without delaying either call.
    pattern = r'Promise\.all\(\[\w+\(\),\w+\(\)\.catch\(\(\)=>null\)\]\)\.then\(\(\[,\w+\]\)=>\{'
    source = asset.read_text()
    start, = re.findall(pattern, source)
    marked = "window.phaseTrace.startData=performance.now();" + start + "window.phaseTrace.dataReady=performance.now();"
    asset.write_text("window.phaseTrace.jsStart=performance.now();" + replace(source, start, marked))
    script = (HERE / "probe.js").read_text().replace("__VERSION__", version).replace("__ENTRY__", entry)
    html.write_text(replace(page, "<head>", f"<head><script>{script}</script>"))


def instrument_native(app):
    for name, extra in [
        ("HintCrashMarker.h", "double processStartMS(void);\ndouble constructorTimeMS(void);"),
        ("HintCrashMarker.c", (HERE / "clock.c").read_text()),
    ]:
        with (app / name).open("a") as file:
            file.write("\n" + extra + "\n")

    delegate = app / "AppDelegate.swift"
    text = delegate.read_text()
    if "override init()" in text:
        text = replace(text, "super.init()", 'super.init()\n        Phase.mark("delegate")')
        begin, end = "crashStart", "crashEnd"
    else:
        text = replace(text, "var window: UIWindow?",
                       'var window: UIWindow?\n    override init() { super.init(); Phase.mark("delegate") }')
        begin, end = "finishStart", "finishEnd"
    start = "HintFailureReportPlugin.start()"
    delegate.write_text(replace(text, start, f'Phase.mark("{begin}")\n        {start}\n        Phase.mark("{end}")'))

    scene = app / "SceneDelegate.swift"
    connect = "SceneDelegateProxy.shared.scene(scene, willConnectTo:"
    scene.write_text(replace(scene.read_text(), connect, 'Phase.mark("scene")\n        ' + connect))

    bridge = app / "HintSpeechRecognitionPlugin.swift"
    hook = "override func capacitorDidLoad() {"
    # The superclass builds the configured WebView and the Capacitor bridge.
    # Preserve both and measure where the scene and the page load overlap.
    events = """
    override func webView(with frame: CGRect, configuration: WKWebViewConfiguration) -> WKWebView {
        Phase.mark("webStart")
        let view = super.webView(with: frame, configuration: configuration)
        Phase.mark("webEnd")
        return view
    }

    override func viewDidLoad() {
        Phase.mark("loadStart")
        super.viewDidLoad()
        Phase.mark("loadEnd")
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        Phase.mark("appeared")
    }

    """

    tail = "bridge?.registerPluginInstance(HintDailyReminderPlugin())"
    text = replace(bridge.read_text(), hook, events + hook + '\n        Phase.mark("bridge")\n        TimeReader().register(webView)')
    text = replace(text, tail, tail + '\n        Phase.mark("plugins")')
    for plugin in ("SpeechRecognition", "FailureReport", "DeviceCredential", "PhotoLibrary", "Screenshot"):
        register = f"bridge?.registerPluginInstance(Hint{plugin}Plugin())"
        text = replace(text, register, register + f'\n        Phase.mark("{plugin}")')
    bridge.write_text(text + "\n" + (HERE / "Probe.swift").read_text())


def add_tests(folder, bundle, paired):
    project = (folder / "App.xcodeproj").rename(folder / "HintLaunch.xcodeproj")
    suite = (HERE / "Tests.swift").read_text()
    if paired:
        suite = replace(suite, 'baselineBundle = ""', f'baselineBundle = "{BUNDLE}"')
    (folder / "Tests.swift").write_text(suite)
    file = project / "project.pbxproj"
    source = replace(file.read_text(), "com.mydailyhint.app", bundle, 2)
    source = replace(source, "CODE_SIGN_ENTITLEMENTS = App/Hint.entitlements;",
                     "SUPPORTED_PLATFORMS = iphonesimulator;", 2)
    objects = replace((HERE / "target.pbx").read_text(), BUNDLE, bundle, 2)
    source = replace(source, "objects = {", "objects = {\n" + objects)
    source = source.replace("children = (", "children = (\n\t\t\t\tE6A11211FEEA1B3E13130001,", 1)
    app = "504EC3041FED79650016851F /* App.app */,"
    source = replace(source, app, "E6A11211FEEA1B3E13130002,\n\t\t\t\t" + app)
    source = replace(source, "targets = (", "targets = (\n\t\t\t\tE6A11211FEEA1B3E13130006,")
    attrs = "E6A11211FEEA1B3E13130006 = {CreatedOnToolsVersion=16.0;TestTargetID=504EC3031FED79650016851F;};"
    file.write_text(replace(source, "TargetAttributes = {", "TargetAttributes = {\n\t\t\t\t\t" + attrs))
    schemes = project / "xcshareddata/xcschemes"
    for old in schemes.glob("*.xcscheme"):
        old.unlink()
    shutil.copy(HERE / "LaunchRelease.xcscheme", schemes)
    return project


def prepare(hint, version, paired=False):
    bundle = BUNDLE + ".after" if paired else BUNDLE
    # Match the original directory depth so local Swift packages still resolve.
    tmp = hint.parents[1] / "tmp"
    tmp.mkdir(exist_ok=True)
    dest = Path(tempfile.mkdtemp(prefix=f"launch-{version}-", dir=tmp))
    ignore = shutil.ignore_patterns("public", "xcuserdata", ".build", "DerivedData")
    shutil.copytree(hint / "ios", dest / "ios", ignore=ignore)
    folder = dest / "ios/App"
    app = folder / "App"
    shutil.copytree(hint / "dist/public", app / "public")
    config = json.loads((hint / "capacitor.config.json").read_text())
    config["appId"] = bundle
    config["packageClassList"] = ["AppPlugin", "FilesystemPlugin", "HapticsPlugin", "KeyboardPlugin", "SharePlugin"]
    (app / "capacitor.config.json").write_text(json.dumps(config))
    (app / "config.xml").write_text('<widget version="1.0.0" xmlns="http://www.w3.org/ns/widgets"><access origin="*"/></widget>')
    info = app / "Info.plist"
    info.write_text(replace(info.read_text(), "<string>Hint</string>", "<string>Hint Launch</string>"))
    instrument_entry(app / "public", version)
    instrument_native(app)
    return add_tests(folder, bundle, paired)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("version", choices=["before", "after"])
    parser.add_argument("--hint", type=Path, default=HINT, help="Built artifacts/hint folder of the revision to time")
    parser.add_argument("--paired", action="store_true", help="Alternate after with an installed before build")
    args = parser.parse_args()
    if args.paired and args.version != "after":
        parser.error("--paired is only valid for the after build")
    print(prepare(args.hint.resolve(), args.version, args.paired))
