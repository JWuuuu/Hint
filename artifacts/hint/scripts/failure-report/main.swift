import Foundation

let directory = URL(fileURLWithPath: CommandLine.arguments[1])
let file = directory.appendingPathComponent("errors.json")
// A clean launch must not open history while checking the crash marker.
// Finish writing the prior report after that check and before the first use.
let deferredFile = directory.appendingPathComponent("deferred.json")
let deferred = HintFailureLog(file: deferredFile, previous: 0)
precondition(!deferred.takeCrash())
let prior = HintFailureLog(file: deferredFile, previous: 0)
prior.append(.ROOM_ERROR, on: .daily)
deferred.append(.APP_ERROR, on: .today)
precondition(deferred.errors.map(\.screen) == [.daily, .today])

let log = HintFailureLog(file: file, previous: 0)
precondition(!log.takeCrash() && log.errors.isEmpty)
for screen in FailureScreen.allCases {
    precondition(FailureScreen.previous(screen.marker) == screen)
}
precondition(FailureScreen.previous(255) == nil)

log.append(.APP_ERROR, on: .onboarding)
for i in 0..<20 { log.append(.REQUEST_FAILED, on: i % 2 == 0 ? .ask : .daily) }
precondition(log.errors.count == 20 && log.errors.first?.screen == .ask)
let next = HintFailureLog(file: file, previous: FailureScreen.tarot.marker)
precondition(next.takeCrash() && !next.takeCrash())
precondition(next.errors.count == 20 && next.errors.first?.screen == .daily)
precondition(next.errors.last?.code == .NATIVE_CRASH && next.errors.last?.screen == .tarot)
let reopened = HintFailureLog(file: file, previous: 0)
precondition(!reopened.takeCrash() && reopened.errors.count == 20)

let privateText = "private question, reading, voice, journal, Ada, 1990-09-12, CODE-1234, Bearer token, https://private.test"
let tampered: [[String: String]] = [["code": "ROOM_ERROR", "screen": "letter", "name": privateText, "message": privateText]]
try JSONEncoder().encode(tampered).write(to: file)
let restored = HintFailureLog(file: file, previous: 0)
let report = HintFailureReport(version: "1.4.2", build: "51", model: "iPhone17,2", system: "27.1",
                               language: "ja", time: Date(timeIntervalSince1970: 0), screen: .settings, errors: restored.errors)
let text = try report.text()
precondition(text == #"{"appVersion":"1.4.2","build":"51","deviceModel":"iPhone17,2","errors":[{"code":"ROOM_ERROR","screen":"letter"}],"iOSVersion":"27.1","language":"ja","screen":"settings","time":"1970-01-01T00:00:00Z"}"#)

for key in ["code", "screen"] {
    var invalid = tampered
    invalid[0][key] = privateText
    try JSONEncoder().encode(invalid).write(to: file)
    let clean = HintFailureLog(file: file, previous: 0)
    precondition(clean.errors.isEmpty)
}
let invalid = HintFailureReport(version: "1.0\nAda", build: "CODE-1234", model: "Ada’s iPad", system: privateText,
                                language: "en\n", time: Date(), screen: .other, errors: [])
let redacted = try invalid.text()
precondition(redacted.components(separatedBy: "unknown").count == 6)
for language in ["en", "zh", "es", "ja", "ko"] {
    let report = HintFailureReport(version: "1.0", build: "15", model: "iPad16,5", system: "18.1.1",
                                   language: language, time: Date(), screen: .today, errors: [])
    precondition(report.language == language && report.deviceModel == "iPad16,5")
}
print("Report fields, redaction, 20-entry history and one-time crash prompt passed.")
