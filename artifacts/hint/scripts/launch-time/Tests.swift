import XCTest

final class LaunchChecks: XCTestCase {
  func testLaunch() {
    continueAfterFailure = false
    let app = XCUIApplication()
    let warmup = ["warm-first", "warm-return"]
    for key in warmup
      + (0..<20).flatMap({ pair in
        (pair % 2 == 0 ? ["first", "return"] : ["return", "first"]).map { "sample-\(pair)-\($0)" }
      }) + ["shot-first", "shot-return", "skip-first"]
    {
      app.launchEnvironment = ["HINT_TIME": key]
      app.launch()
      XCTAssertTrue(app.staticTexts["launch-complete"].waitForExistence(timeout: 24), key)
      app.terminate()
    }
  }
}
