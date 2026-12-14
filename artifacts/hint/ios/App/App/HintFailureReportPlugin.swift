import Capacitor
import UIKit
import UniformTypeIdentifiers

@objc(HintFailureReportPlugin)
public class HintFailureReportPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "HintFailureReportPlugin"
    public let jsName = "HintFailureReport"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "setScreen", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "record", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "takeCrash", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "copyReport", returnType: CAPPluginReturnPromise)
    ]

    // Caches stays out of device backups. The queue keeps disk work off the UI
    // thread and orders a copy after any failures that just reached the bridge.
    private static let queue = DispatchQueue(label: "com.mydailyhint.failure-report")
    private static let previous = HintInstallCrashMarker(URL.cachesDirectory.appendingPathComponent("hint-crash-v1").path)
    private static let log = HintFailureLog(file: URL.cachesDirectory.appendingPathComponent("hint-errors-v1.json"), previous: previous)
    private static var current: FailureScreen = .launch

    static func start() {
        // Arm the marker before the first scene starts, even if the bridge never loads.
        if previous != 0 {
            queue.async { _ = log }
        }
    }

    @objc public func setScreen(_ call: CAPPluginCall) {
        Self.queue.async {
            Self.current = FailureScreen(rawValue: call.getString("screen") ?? "") ?? .other
            HintSetCrashScreen(Self.current.marker)
            call.resolve()
        }
    }

    @objc public func record(_ call: CAPPluginCall) {
        Self.queue.async {
            if let code = FailureCode(rawValue: call.getString("code") ?? ""), code != .NATIVE_CRASH {
                Self.log.append(code, on: Self.current)
            }
            call.resolve()
        }
    }

    @objc public func takeCrash(_ call: CAPPluginCall) {
        Self.queue.async { call.resolve(["crashed": Self.log.takeCrash()]) }
    }

    @objc public func copyReport(_ call: CAPPluginCall) {
        Self.queue.async {
            let screen = Self.current
            let errors = Self.log.errors
            DispatchQueue.main.async {
                let bundle = Bundle.main
                let report = HintFailureReport(
                    version: bundle.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "",
                    build: bundle.object(forInfoDictionaryKey: "CFBundleVersion") as? String ?? "",
                    model: Self.deviceModel(), system: UIDevice.current.systemVersion,
                    language: call.getString("language") ?? "", time: Date(), screen: screen, errors: errors
                )
                guard let text = try? report.text() else { call.reject("Copy failed"); return }
                UIPasteboard.general.setItems([[UTType.utf8PlainText.identifier: text]], options: [.localOnly: true])
                call.resolve()
            }
        }
    }

    private static func deviceModel() -> String {
        // The hardware model is shared by all devices of its type. Never read
        // the owner's device name or an installation identifier.
        #if targetEnvironment(simulator)
        return ProcessInfo.processInfo.environment["SIMULATOR_MODEL_IDENTIFIER"] ?? UIDevice.current.model
        #else
        var info = utsname()
        guard uname(&info) == 0 else { return UIDevice.current.model }
        return withUnsafeBytes(of: &info.machine) { String(decoding: $0.prefix { $0 != 0 }, as: UTF8.self) }
        #endif
    }
}
