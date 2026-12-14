#if targetEnvironment(simulator)
import XCTest

final class AuditTests: XCTestCase {
    @MainActor func testMainScreens() throws {
        guard #available(iOS 27.0, *) else { throw XCTSkip("Requires the iOS 27 VoiceOver service") }
        let service = XCUIDevice.shared.voiceOverService
        let wasEnabled = service.isEnabled
        defer { if !wasEnabled && service.isEnabled { try? service.disable() } }
        var serviceError = ""
        if !wasEnabled {
            do { try service.enable() } catch { serviceError = String(describing: error) }
        }
        let screens = ["welcome","tester","consent","today","daily","astrology","ask","voice","history","journal","profile","edit","settings","help","rooms","question","room","pick","reveal","reading","receipt","share"]
        let app = XCUIApplication()
        for theme in ["bright", "dark"] {
            app.launchArguments = ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXXXL"]
            app.launchEnvironment["AX_THEME"] = theme
            app.launch()
            defer { app.terminate() }
            let marker = app.descendants(matching: .any).matching(identifier: "audit-stage").firstMatch
            for stage in screens + ["done"] {
                let pred = NSPredicate(format:"exists == true AND (value == %@ OR value == 'error')", stage)
                let wait = XCTNSPredicateExpectation(predicate: pred, object: marker)
                guard XCTWaiter.wait(for: [wait], timeout: 20) == .completed,
                      marker.value as? String == stage else {
                    XCTFail("Missing \(stage) in \(theme)")
                    return
                }
                if stage == "done" { break }
                var issues = [[String:Any]]()
                var auditError = ""
                let order = app.debugDescription
                do {
                    try app.performAccessibilityAudit(for: .all) { issue in
                        issues.append(["type": issue.auditType.rawValue, "summary": issue.compactDescription,
                                       "detail": issue.detailedDescription, "element": issue.element?.description ?? ""])
                        return true
                    }
                } catch { auditError = String(describing:error) }
                var focus = [String]()
                var focusError = serviceError
                if service.isEnabled {
                    do {
                        if let current = try? service.currentSpeech() {
                            if current.utterance.hasPrefix("Resize Hint Audit") {
                                // iPad can start on the system window handle at the end of the tree.
                                for _ in 0..<9 {
                                    let previous = try service.moveBackward().utterance
                                    if previous.hasPrefix("Skip intro") { break }
                                }
                                focus.append(try service.currentSpeech().utterance)
                            } else {
                                focus.append(current.utterance)
                            }
                        }
                        // WebKit can repeat the current item after a screen change.
                        // Return one step, then try the same forward transition again.
                        for step in 0..<7 {
                            var next = try service.moveForward().utterance
                            if next == focus.last && step == 0 {
                                let previous = try service.moveBackward().utterance
                                next = try service.moveForward().utterance
                                if previous != next && next == focus.last {
                                    next = try service.moveForward().utterance
                                }
                            }
                            if next == focus.last { break }
                            focus.append(next)
                            if focus.count == 7 || next.hasPrefix("Audit checkpoint") { break }
                        }
                    } catch { focusError = String(describing: error) }
                }
                let row: [String:Any] = ["stage":stage, "theme":theme, "hierarchy":order, "issues":issues,
                                         "focus":focus, "focusError":focusError, "auditError":auditError]
                let bytes = try JSONSerialization.data(withJSONObject: row)
                let name = "audit1214-\(theme)-\(stage).json"
                let attachment = XCTAttachment(data:bytes, uniformTypeIdentifier:"public.json")
                attachment.name = name
                attachment.lifetime = .keepAlways
                add(attachment)
                let dir = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
                try? bytes.write(to:dir.appendingPathComponent(name), options:.atomic)
                CFNotificationCenterPostNotification(CFNotificationCenterGetDarwinNotifyCenter(),
                  CFNotificationName("com.mydailyhint.audit1214.next" as CFString),nil,nil,true)
            }
        }
    }
}
#endif
