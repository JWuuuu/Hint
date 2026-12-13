#if targetEnvironment(simulator)
// A noninteractive accessibility marker passes coordinates to XCTest.
// The app's real controls still receive the native touch.
private final class ExploreBridge: NSObject, WKScriptMessageHandler {
    private let marker = UIView(frame: CGRect(x: 2, y: 48, width: 3, height: 3))

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let web = message.webView, let window = web.window,
              let data = message.body as? [String: Any], let stage = data["stage"] as? String else { return }
        if marker.superview == nil {
            marker.isUserInteractionEnabled = false
            marker.isAccessibilityElement = true
            marker.accessibilityIdentifier = "explore-stage"
            marker.accessibilityLabel = "explore-stage"
            window.addSubview(marker)
        }
        if let x = data["x"] as? Double, let y = data["y"] as? Double {
            let point = web.convert(CGPoint(x: x, y: y), to: window)
            guard window.hitTest(point, with: nil)?.isDescendant(of: web) == true else {
                marker.accessibilityValue = "error|Native view blocks \(stage)"
                return
            }
            marker.accessibilityValue = "\(stage)|\(point.x)|\(point.y)"
        } else {
            marker.accessibilityValue = stage
        }
    }
}
#endif
