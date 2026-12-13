private func instant() -> Double { Date().timeIntervalSince1970 * 1000 }
enum Phase {
  static var log = [String: Double]()
  static func mark(_ name: String) { log[name] = instant() }
}
final class TimeReader: NSObject, WKScriptMessageHandler {
  let key = ProcessInfo.processInfo.environment["HINT_TIME"] ?? "run-return"
  func register(_ web: WKWebView?) {
    let script = "window.hintSample = '\(key)';"
    let uc = web?.configuration.userContentController
    uc?.addUserScript(
      WKUserScript(source: script, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    uc?.add(self, name: "meter")
  }
  func userContentController(
    _ userContentController: WKUserContentController, didReceive message: WKScriptMessage
  ) {
    let end = instant()
    guard let web = message.webView, let window = web.window,
      var data = message.body as? [String: Any], let version = data["version"] as? String
    else { return }
    let pid = ProcessInfo.processInfo.processIdentifier
    let stem = "p3-" + version + "-" + key + "-" + String(pid)
    let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
    if let shot = data["shot"] as? String {
      let snap = UIGraphicsImageRenderer(bounds: window.bounds).image { _ in
        window.drawHierarchy(in: window.bounds, afterScreenUpdates: true)
      }
      try? snap.jpegData(compressionQuality: 0.95)?.write(
        to: docs.appendingPathComponent(stem + "-" + shot + ".jpg"), options: .atomic)
      return
    }
    data["key"] = key
    data["pid"] = pid
    data["model"] = ProcessInfo.processInfo.environment["SIMULATOR_MODEL_IDENTIFIER"] ?? "unknown"
    data["os"] = UIDevice.current.systemVersion
    data["process"] = processStartMS()
    data["ctor"] = constructorTimeMS()
    data["end"] = end
    data["times"] = Phase.log
    try? JSONSerialization.data(withJSONObject: data, options: [.sortedKeys]).write(
      to: docs.appendingPathComponent(stem + ".json"), options: .atomic)
    let finished = key.hasPrefix("skip-") ? data["skipped"] != nil : data["usable"] != nil
    let clean = (data["errors"] as? [String])?.isEmpty == true
    if !key.hasPrefix("run-"), finished, clean, data["skipReady"] != nil {
      let label = UILabel(frame: CGRect(x: 12, y: 78, width: 290, height: 32))
      label.text = "launch-complete"
      label.accessibilityIdentifier = "launch-complete"
      window.addSubview(label)
    }
  }
}
