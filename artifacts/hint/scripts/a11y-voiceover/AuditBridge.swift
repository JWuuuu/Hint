#if targetEnvironment(simulator)
private final class AuditBridge: NSObject, WKScriptMessageHandler {
    private let marker = UIView(frame: CGRect(x: 1, y: 60, width: 3, height: 3))
    private weak var web: WKWebView?
    private var stage: String?
    private let signal = "com.mydailyhint.audit1214.next" as CFString

    override init() {
        super.init()
        marker.isUserInteractionEnabled = false
        marker.isAccessibilityElement = true
        marker.accessibilityIdentifier = "audit-stage"
        marker.accessibilityLabel = "Audit checkpoint"
        CFNotificationCenterAddObserver(CFNotificationCenterGetDarwinNotifyCenter(),
            Unmanaged.passUnretained(self).toOpaque(), { _, ptr, _, _, _ in
                guard let ptr else { return }
                let bridge = Unmanaged<AuditBridge>.fromOpaque(ptr).takeUnretainedValue()
                DispatchQueue.main.async { bridge.next() }
            }, signal, nil, .deliverImmediately)
    }

    deinit {
        CFNotificationCenterRemoveEveryObserver(CFNotificationCenterGetDarwinNotifyCenter(), Unmanaged.passUnretained(self).toOpaque())
    }

    private func next() {
        guard stage != nil else { return }
        stage = nil
        marker.accessibilityValue = "loading"
        web?.evaluateJavaScript("window.auditNext()")
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let web = message.webView, let window = web.window, var data = message.body as? [String: Any],
              let name = data["name"] as? String else { return }
        self.web = web
        stage = name
        let env = ProcessInfo.processInfo.environment
        let model = env["SIMULATOR_MODEL_IDENTIFIER"] ?? "unknown"
        let stem = ["ax1214", model, env["AX_THEME"]!, name].joined(separator: "-")
        let dir = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        data["category"] = UIApplication.shared.preferredContentSizeCategory.rawValue
        data["bodySize"] = UIFont.preferredFont(forTextStyle: .body).pointSize
        data["voiceOver"] = UIAccessibility.isVoiceOverRunning
        let snapshot = UIGraphicsImageRenderer(bounds: window.bounds).image { _ in
            window.drawHierarchy(in: window.bounds, afterScreenUpdates: true)
        }
        try? snapshot.jpegData(compressionQuality: 0.93)?.write(to: dir.appendingPathComponent(stem + ".jpg"), options: .atomic)
        try? JSONSerialization.data(withJSONObject: data).write(to: dir.appendingPathComponent(stem + ".json"), options: .atomic)
        if marker.superview == nil { window.addSubview(marker) }
        marker.accessibilityValue = name
        UIAccessibility.post(notification: .screenChanged, argument: nil)
    }
}
#endif
