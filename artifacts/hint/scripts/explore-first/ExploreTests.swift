#if targetEnvironment(simulator)
import XCTest

final class ExploreTests: XCTestCase {
    @MainActor func testExploreWithoutInvite() throws {
        continueAfterFailure = false
        for theme in ["light", "dark"] {
            let app = XCUIApplication()
            app.launchEnvironment["EXPLORE_TEST_THEME"] = theme
            app.launch()
            defer { app.terminate() }

            let marker = app.descendants(matching: .any).matching(identifier: "explore-stage").firstMatch
            for stage in ["welcome", "invite", "consent", "today", "done"] {
                let ready = NSPredicate(format: "exists == true AND (value BEGINSWITH %@ OR value BEGINSWITH 'error')", stage)
                let wait = XCTNSPredicateExpectation(predicate: ready, object: marker)
                XCTAssertEqual(XCTWaiter.wait(for: [wait], timeout: 35), .completed, "\(theme) \(stage)")
                let value = try XCTUnwrap(marker.value as? String)
                let fields = value.components(separatedBy: "|")
                XCTAssertEqual(fields.first, stage, "\(theme) \(value)")

                let attachment = XCTAttachment(screenshot: app.screenshot())
                attachment.name = "\(theme)-\(stage == "done" ? "daily" : stage)"
                attachment.lifetime = .keepAlways
                add(attachment)
                if stage == "done" { continue }
                XCTAssertEqual(fields.count, 3)
                let x = try XCTUnwrap(Double(fields[1]))
                let y = try XCTUnwrap(Double(fields[2]))
                app.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: x, dy: y)).tap()
            }
        }
    }
}
#endif
