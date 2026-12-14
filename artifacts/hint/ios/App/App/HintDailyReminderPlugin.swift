import Capacitor
import UIKit
import UserNotifications

@objc(HintDailyReminderPlugin)
public class HintDailyReminderPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "HintDailyReminderPlugin"
    public let jsName = "HintDailyReminder"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "request", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "replace", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "settings", returnType: CAPPluginReturnPromise)
    ]

    private let prefix = "hint.daily."
    // The bridge accepts only a language and calendar times. Reading content
    // and profile details never enter the notification payload.
    private static let messages = [
        "en": "Your daily Hint is ready.",
        "zh": "今天的 Hint 已准备好了。",
        "es": "Tu Hint de hoy está listo.",
        "ja": "今日のHintが届きました。",
        "ko": "오늘의 Hint가 도착했어요."
    ]

    @objc public func status(_ call: CAPPluginCall) {
        let center = UNUserNotificationCenter.current()
        center.getNotificationSettings { settings in
            let state: String
            switch settings.authorizationStatus {
            case .authorized, .provisional, .ephemeral: state = "granted"
            case .notDetermined: state = "prompt"
            default: state = "denied"
            }
            call.resolve(["permission": state])
        }
    }

    @objc public func request(_ call: CAPPluginCall) {
        let center = UNUserNotificationCenter.current()
        center.requestAuthorization(options: [.alert, .sound]) { _, error in
            if let error { call.reject("Could not request notifications", nil, error) }
            else { self.status(call) }
        }
    }

    @objc public func settings(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let url = URL(string: UIApplication.openNotificationSettingsURLString) else {
                call.reject("Settings unavailable")
                return
            }
            UIApplication.shared.open(url) { opened in
                if opened { call.resolve() } else { call.reject("Settings unavailable") }
            }
        }
    }

    @objc public func replace(_ call: CAPPluginCall) {
        guard let dates = call.getArray("dates", JSObject.self), dates.count <= 7,
              let body = Self.messages[call.getString("language") ?? "en"] else {
            call.reject("Invalid dates or language")
            return
        }
        var requests: [UNNotificationRequest] = []
        for date in dates {
            guard let year = date["year"] as? Int, let month = date["month"] as? Int,
                  let day = date["day"] as? Int, let hour = date["hour"] as? Int,
                  let minute = date["minute"] as? Int else {
                call.reject("Invalid reminder time")
                return
            }
            // Floating Gregorian components follow the phone when it travels.
            let parts = DateComponents(calendar: Calendar(identifier: .gregorian), year: year,
                                       month: month, day: day, hour: hour, minute: minute)
            guard parts.isValidDate else { call.reject("Invalid date"); return }
            let trigger = UNCalendarNotificationTrigger(dateMatching: parts, repeats: false)
            guard trigger.nextTriggerDate() != nil else { continue }
            let content = UNMutableNotificationContent()
            content.body = body
            content.sound = .default
            let id = prefix + "\(year)-\(month)-\(day)"
            requests.append(UNNotificationRequest(identifier: id, content: content, trigger: trigger))
        }
        Task {
            let center = UNUserNotificationCenter.current()
            let keep = Set(requests.map(\.identifier))
            let pending = await center.pendingNotificationRequests()
            let obsolete = pending.map(\.identifier).filter { $0.hasPrefix(prefix) && !keep.contains($0) }
            center.removePendingNotificationRequests(withIdentifiers: obsolete)
            do {
                // Adding an existing identifier replaces its time without duplicating it.
                for request in requests { try await center.add(request) }
                call.resolve()
            } catch {
                call.reject("Could not schedule reminders", nil, error)
            }
        }
    }
}
