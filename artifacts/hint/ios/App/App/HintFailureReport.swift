import Foundation

// Only these fixed identifiers may cross from a room into a report. Keep the
// order stable and append new screens at the end: the marker stores index + 1.
enum FailureScreen: String, Codable, CaseIterable {
    case launch, today, daily, tarot, ask, astrology, history, letter, profile, settings
    case storage, services, editProfile, onboarding, tester, consent, recovery
    case about, support, privacy, terms, disclaimer, rooms, animalTarot, compatibility
    case dream, journal, login, other

    var marker: UInt8 { UInt8(Self.allCases.firstIndex(of: self)! + 1) }

    static func previous(_ marker: UInt8) -> Self? {
        let index = Int(marker) - 1
        return allCases.indices.contains(index) ? allCases[index] : nil
    }
}

enum FailureCode: String, Codable {
    case APP_ERROR, PROMISE_ERROR, ROOM_ERROR, STARTUP_ERROR, CONNECTION_ERROR, STORAGE_ERROR
    case REQUEST_FAILED, REQUEST_TIMEOUT, ACCESS_DENIED, RATE_LIMITED, SERVER_ERROR
    case NATIVE_CRASH
}

struct HintFailureReport: Encodable {
    static let limit = 20

    struct Entry: Codable {
        let code: FailureCode
        let screen: FailureScreen
    }

    let appVersion: String
    let build: String
    let deviceModel: String
    let iOSVersion: String
    let language: String
    let time: Date
    let screen: FailureScreen
    let errors: [Entry]

    init(version: String, build: String, model: String, system: String, language: String,
         time: Date, screen: FailureScreen, errors: [Entry]) {
        func checked(_ value: String, _ pattern: String) -> String {
            value.range(of: pattern, options: .regularExpression) == nil ? "unknown" : value
        }
        let versionPattern = #"\A[0-9]{1,10}(\.[0-9]{1,5}){0,2}\z"#
        self.appVersion = checked(version, versionPattern)
        self.build = checked(build, versionPattern)
        self.deviceModel = checked(model, #"\A(iPhone|iPad|iPod)([0-9]{1,3},[0-9]{1,3})?\z"#)
        self.iOSVersion = checked(system, versionPattern)
        self.language = checked(language, #"\A(en|zh|es|ja|ko)\z"#)
        self.time = time
        self.screen = screen
        self.errors = Array(errors.suffix(Self.limit))
    }

    func text() throws -> String {
        let encoder = JSONEncoder()
        encoder.dateEncodingStrategy = .iso8601
        encoder.outputFormatting = [.sortedKeys]
        return String(decoding: try encoder.encode(self), as: UTF8.self)
    }
}

// A typed round trip also discards unexpected fields added to a cached entry.
final class HintFailureLog {
    private let file: URL
    // The native marker alone answers the normal launch check. Read history
    // only for an actual crash, a new error or a request to copy the report.
    private(set) lazy var errors: [HintFailureReport.Entry] = {
        let saved = try? JSONDecoder().decode([HintFailureReport.Entry].self, from: Data(contentsOf: file))
        return Array((saved ?? []).suffix(HintFailureReport.limit))
    }()
    private var pendingCrash = false

    init(file: URL, previous: UInt8) {
        self.file = file
        if let screen = FailureScreen.previous(previous) {
            append(.NATIVE_CRASH, on: screen)
            pendingCrash = true
        }
    }

    func takeCrash() -> Bool {
        defer { pendingCrash = false }
        return pendingCrash
    }

    func append(_ code: FailureCode, on screen: FailureScreen) {
        errors.append(.init(code: code, screen: screen))
        if errors.count > HintFailureReport.limit { errors.removeFirst() }
        // Keep the in-memory report usable if the device is out of space.
        try? JSONEncoder().encode(errors).write(to: file, options: .atomic)
    }
}
