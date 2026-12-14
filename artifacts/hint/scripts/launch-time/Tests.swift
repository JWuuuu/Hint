#if targetEnvironment(simulator)
import XCTest

final class LaunchChecks: XCTestCase {
  // In paired mode the baseline is installed separately on the same Simulator.
  private let baselineBundle = ""
  private let independentHost = false

  private func check(_ key: String, on app: XCUIApplication) {
    app.launchEnvironment = ["HINT_TIME": key]
    app.launch()
    defer { app.terminate() }
    XCTAssertTrue(app.staticTexts["launch-complete"].waitForExistence(timeout: 45), key)
  }

  func testLaunch() {
    continueAfterFailure = false
    let app = independentHost
      ? XCUIApplication(bundleIdentifier: baselineBundle + ".after")
      : XCUIApplication()
    let baseline = baselineBundle.isEmpty ? nil : XCUIApplication(bundleIdentifier: baselineBundle)

    for key in ["warm-first", "warm-return"] {
      if let baseline { check(key, on: baseline) }
      check(key, on: app)
    }

    // Reverse both the welcome state and the app order for each new pair.
    for pair in 0..<20 {
      let firstThenReturn = pair.isMultiple(of: 2)
      let paths = firstThenReturn ? ["first", "return"] : ["return", "first"]
      for path in paths {
        let key = "sample-\(pair)-\(path)"
        let baselineFirst = (path == "first") == firstThenReturn
        if let baseline, baselineFirst { check(key, on: baseline) }
        check(key, on: app)
        if let baseline, !baselineFirst { check(key, on: baseline) }
      }
    }

    for key in ["shot-first", "shot-return", "skip-first"] {
      if let baseline { check(key, on: baseline) }
      check(key, on: app)
    }

    // Exploratory only. The four host launches are never benchmark samples.
    guard independentHost else { return }
    let host = XCUIApplication()
    for key in ["focus-off-1-return", "focus-on-1-return", "focus-on-2-return", "focus-off-2-return"] {
      check(key, on: host)
    }
  }
}
#endif
