#if targetEnvironment(simulator)
import XCTest

final class AuditTests: XCTestCase {
    @MainActor func testMainScreens() throws {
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
                // The element tree records order without changing the device's speech settings.
                let row: [String:Any] = ["stage":stage, "theme":theme, "hierarchy":order, "issues":issues,
                                         "focus":[String](), "focusError":"", "auditError":auditError]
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
