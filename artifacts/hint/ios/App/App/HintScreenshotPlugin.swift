import Capacitor
import UIKit
import WebKit

@objc(HintScreenshotPlugin)
public final class HintScreenshotPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "HintScreenshotPlugin"
    public let jsName = "HintScreenshot"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "takeImage", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "discard", returnType: CAPPluginReturnPromise)
    ]

    private var pending: (id: String, image: UIImage)?

    public override func load() {
        super.load()
        NotificationCenter.default.addObserver(self, selector: #selector(screenshot),
            name: UIApplication.userDidTakeScreenshotNotification, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(clear),
            name: UIApplication.didEnterBackgroundNotification, object: nil)
    }

    deinit { NotificationCenter.default.removeObserver(self) }

    @objc private func clear() { pending = nil }

    @objc private func screenshot() {
        guard let view = bridge?.webView,
              view.window?.windowScene?.activationState == .foregroundActive,
              bridge?.viewController?.presentedViewController == nil,
              !view.bounds.isEmpty else { return }

        // iOS only sends a notification. Freeze this app's view before the prompt
        // appears, without reading Photos or capturing another window on iPad.
        let id = UUID().uuidString
        let format = UIGraphicsImageRendererFormat()
        format.scale = min(format.scale, 2048 / max(view.bounds.width, view.bounds.height))
        format.opaque = true
        var drawn = false
        let image = UIGraphicsImageRenderer(bounds: view.bounds, format: format).image { _ in
            drawn = view.drawHierarchy(in: view.bounds, afterScreenUpdates: false)
        }
        pending = drawn ? (id, image) : nil
        notifyListeners("screenshotTaken", data: ["id": id])
        DispatchQueue.main.asyncAfter(deadline: .now() + 10) { [weak self] in
            if self?.pending?.id == id { self?.clear() }
        }
    }

    @objc func discard(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            if self?.pending?.id == call.getString("id") { self?.clear() }
            call.resolve()
        }
    }

    @objc func takeImage(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            guard let shot = self?.pending, shot.id == call.getString("id") else {
                call.reject("Screenshot unavailable")
                return
            }
            self?.clear()
            DispatchQueue.global(qos: .userInitiated).async {
                guard let png = shot.image.pngData() else {
                    call.reject("Screenshot unavailable")
                    return
                }
                call.resolve(["base64": png.base64EncodedString()])
            }
        }
    }
}
