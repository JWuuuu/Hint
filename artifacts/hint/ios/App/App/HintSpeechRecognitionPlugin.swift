import AVFoundation
import Capacitor
import Speech
import UIKit
import WebKit

@objc(HintSpeechRecognitionPlugin)
public class HintSpeechRecognitionPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "HintSpeechRecognitionPlugin"
    public let jsName = "HintSpeechRecognition"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "available", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestPermissions", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "cancel", returnType: CAPPluginReturnPromise)
    ]

    // Registration, interruptions and cancellation must not start an audio engine.
    private var audioEngine: AVAudioEngine?
    private var recognitionRequest: SFSpeechAudioBufferRecognitionRequest?
    private var recognitionTask: SFSpeechRecognitionTask?
    private var tapInstalled = false
    private var audioInputEnded = true
    private var activeRecognitionId: UUID?
    private var activeClientSessionId: String?
    private var gracefulStopTimeout: DispatchWorkItem?
    /// A kept-open session listens through pauses: when iOS ends a recognition task
    /// by itself, a fresh task takes over and the words so far are carried forward.
    private var keepListening = false
    private var conversation = false
    private var committedTranscript = ""
    private var segmentTranscript = ""
    private var taskRestarts: [Date] = []
    /// Where the microphone tap sends audio. The tap runs on the audio thread, and a
    /// kept-open session swaps this request when a fresh task takes over.
    private let tapLock = NSLock()
    private var tapRequest: SFSpeechAudioBufferRecognitionRequest?
    /// Touched only from the audio thread.
    private var lastLevelSentAt: CFTimeInterval = 0
    // Bridge calls can be cancelled before their queued main-thread work runs.
    private let speechCommandLock = NSLock()
    private var speechCommandGeneration: UInt64 = 0
    private var speechCommandSessionId: String?
    /// The app's audio category before dictation switched it to record-only.
    private var previousAudioCategory: (category: AVAudioSession.Category, mode: AVAudioSession.Mode, options: AVAudioSession.CategoryOptions)?

    // Called with speechCommandLock held. Observe before the first command
    // is queued so an interruption can still cancel a pending start.
    private var observingSpeech = false
    private func observeSpeechInterruptions() {
        guard !observingSpeech else { return }
        observingSpeech = true
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(handleAppDidEnterBackground),
            name: UIApplication.didEnterBackgroundNotification,
            object: nil
        )
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(handleAudioSessionInterruption(_:)),
            name: AVAudioSession.interruptionNotification,
            object: nil
        )
    }

    deinit {
        NotificationCenter.default.removeObserver(self)
        stopRecognition(notify: false)
    }

    @objc public func available(_ call: CAPPluginCall) {
        let locale = call.getString("language") ?? Locale.current.identifier
        let recognizer = SFSpeechRecognizer(locale: Locale(identifier: locale))
        let speech = SFSpeechRecognizer.authorizationStatus()
        let denied = speech == .denied || speech == .restricted || AVAudioSession.sharedInstance().recordPermission == .denied
        call.resolve(["available": recognizer?.isAvailable == true, "permissionDenied": denied])
    }

    @objc override public func requestPermissions(_ call: CAPPluginCall) {
        SFSpeechRecognizer.requestAuthorization { speechStatus in
            AVAudioSession.sharedInstance().requestRecordPermission { microphoneGranted in
                let speechGranted = speechStatus == .authorized
                DispatchQueue.main.async {
                    call.resolve([
                        "speechRecognition": speechGranted ? "granted" : "denied",
                        "microphone": microphoneGranted ? "granted" : "denied"
                    ])
                }
            }
        }
    }

    @objc public func start(_ call: CAPPluginCall) {
        let sessionId = call.getString("sessionId") ?? UUID().uuidString
        let command = nextSpeechCommand(sessionId: sessionId)
        DispatchQueue.main.async { [weak self] in
            guard let self else {
                call.reject("Speech recognition is unavailable")
                return
            }
            guard self.isCurrentSpeechCommand(command) else {
                call.reject("Speech recognition startup was cancelled")
                return
            }
            self.stopRecognition(notify: false)
            guard UIApplication.shared.applicationState == .active else {
                call.reject("Speech recognition startup was cancelled")
                return
            }
            self.startRecognition(call, sessionId: sessionId)
        }
    }

    private func nextSpeechCommand(sessionId: String? = nil) -> UInt64 {
        speechCommandLock.lock()
        defer { speechCommandLock.unlock() }
        speechCommandGeneration &+= 1
        if let sessionId {
            observeSpeechInterruptions()
            speechCommandSessionId = sessionId
        }
        return speechCommandGeneration
    }

    private func nextSpeechCommand(matching sessionId: String?) -> UInt64? {
        speechCommandLock.lock()
        defer { speechCommandLock.unlock() }
        // A late Stop/cancel from an older web session must not invalidate a
        // newer start, including while that start is queued on the main thread.
        guard sessionId == nil || speechCommandSessionId == sessionId else { return nil }
        speechCommandGeneration &+= 1
        return speechCommandGeneration
    }

    private func isCurrentSpeechCommand(_ command: UInt64) -> Bool {
        speechCommandLock.lock()
        defer { speechCommandLock.unlock() }
        return speechCommandGeneration == command
    }

    private func startRecognition(_ call: CAPPluginCall, sessionId: String) {
        guard SFSpeechRecognizer.authorizationStatus() == .authorized,
              AVAudioSession.sharedInstance().recordPermission == .granted else {
            call.reject("Speech recognition permission is required")
            return
        }

        let locale = call.getString("language") ?? Locale.current.identifier
        guard let recognizer = SFSpeechRecognizer(locale: Locale(identifier: locale)),
              recognizer.isAvailable else {
            call.reject("Speech recognition is unavailable")
            return
        }

        let recognitionId = UUID()
        activeRecognitionId = recognitionId
        activeClientSessionId = sessionId
        keepListening = call.getBool("keepListening") ?? false
        conversation = call.getBool("conversation") ?? false
        committedTranscript = ""
        segmentTranscript = ""
        taskRestarts = []
        audioInputEnded = false

        do {
            let session = AVAudioSession.sharedInstance()
            if previousAudioCategory == nil {
                previousAudioCategory = (session.category, session.mode, session.categoryOptions)
            }
            try session.setCategory(.record, mode: .measurement, options: [.duckOthers])
            try session.setActive(true, options: .notifyOthersOnDeactivation)

            let audioEngine = self.audioEngine ?? AVAudioEngine()
            self.audioEngine = audioEngine
            let inputNode = audioEngine.inputNode
            let format = inputNode.outputFormat(forBus: 0)
            guard format.sampleRate > 0, format.channelCount > 0 else {
                stopRecognition(notify: false)
                call.reject("Microphone input is unavailable")
                return
            }
            inputNode.installTap(onBus: 0, bufferSize: 1_024, format: format) { [weak self] buffer, _ in
                guard let self else { return }
                self.tapLock.lock()
                let request = self.tapRequest
                self.tapLock.unlock()
                request?.append(buffer)
                self.reportLevel(of: buffer, recognitionId: recognitionId, sessionId: sessionId)
            }
            tapInstalled = true
            audioEngine.prepare()
            try audioEngine.start()

            beginRecognitionTask(recognizer: recognizer, recognitionId: recognitionId, sessionId: sessionId)
            notifyListeners("listeningState", data: ["status": "started", "sessionId": sessionId])
            call.resolve(["matches": []])
        } catch {
            stopRecognition(notify: false)
            call.reject("Could not start speech recognition", nil, error)
        }
    }

    /// Starts one recognition task on the running microphone. Called once per session,
    /// and again each time a kept-open session's task ends by itself.
    private func beginRecognitionTask(recognizer: SFSpeechRecognizer, recognitionId: UUID, sessionId: String) {
        let request = SFSpeechAudioBufferRecognitionRequest()
        request.shouldReportPartialResults = true
        if #available(iOS 16, *), conversation { request.addsPunctuation = true }
        recognitionRequest = request
        tapLock.lock()
        tapRequest = request
        tapLock.unlock()

        recognitionTask = recognizer.recognitionTask(with: request) { [weak self] result, error in
            DispatchQueue.main.async {
                // A task that was replaced can still report; only the current one counts.
                guard let self, self.activeRecognitionId == recognitionId, self.recognitionRequest === request else { return }
                guard UIApplication.shared.applicationState == .active else {
                    self.stopRecognition(notify: true, interrupted: true)
                    return
                }
                let stopRequested = self.gracefulStopTimeout != nil
                let heard = result?.bestTranscription.formattedString.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
                if !heard.isEmpty { self.segmentTranscript = heard }
                let taskEnded = result?.isFinal == true || error != nil
                let carriesOn = taskEnded && self.keepListening && !stopRequested
                    && self.audioEngine?.isRunning == true && recognizer.isAvailable && self.allowsTaskRestart()
                // A call can end the audio engine before iOS delivers the interruption.
                // Only an intentional Stop may finalize a kept-open turn.
                let interrupted = taskEnded && self.keepListening && !stopRequested && !carriesOn
                let transcript = Self.joined(self.committedTranscript, self.segmentTranscript)
                if !transcript.isEmpty, !heard.isEmpty || taskEnded {
                    self.notifyListeners("partialResults", data: [
                        "matches": [transcript],
                        "isFinal": (result?.isFinal ?? false) && !carriesOn && !interrupted,
                        "sessionId": sessionId
                    ])
                }
                if interrupted {
                    self.stopRecognition(notify: true, interrupted: true)
                    return
                }
                if carriesOn {
                    self.committedTranscript = transcript
                    self.segmentTranscript = ""
                    self.beginRecognitionTask(recognizer: recognizer, recognitionId: recognitionId, sessionId: sessionId)
                    return
                }
                // After Stop, "no speech" is an ordinary ending, not a failure to report.
                if let error, result?.isFinal != true, !stopRequested {
                    self.notifyListeners("speechError", data: ["message": error.localizedDescription, "sessionId": sessionId])
                }
                if taskEnded {
                    self.stopRecognition(notify: true, cancelTask: result?.isFinal != true)
                }
            }
        }
    }

    /// A recogniser that keeps ending at once must not be restarted in a tight loop.
    private func allowsTaskRestart() -> Bool {
        let now = Date()
        taskRestarts = taskRestarts.filter { now.timeIntervalSince($0) < 10 }
        guard taskRestarts.count < 4 else { return false }
        taskRestarts.append(now)
        return true
    }

    /// Joins the words of an earlier task and the current one. Chinese and Japanese
    /// take no space between them; other languages do.
    private static func joined(_ earlier: String, _ current: String) -> String {
        if earlier.isEmpty { return current }
        if current.isEmpty { return earlier }
        let unspaced: (Character) -> Bool = { character in
            character.unicodeScalars.contains { (0x2E80...0x9FFF).contains($0.value) || (0xFF00...0xFFEF).contains($0.value) }
        }
        if let last = earlier.last, let first = current.first, unspaced(last) || unspaced(first) {
            return earlier + current
        }
        return earlier + " " + current
    }

    /// Loudness of one microphone buffer as 0...1 on a decibel scale (-50 dB to -10 dB),
    /// the same mapping as src/lib/voiceLevel.ts, sent about 20 times a second.
    private func reportLevel(of buffer: AVAudioPCMBuffer, recognitionId: UUID, sessionId: String) {
        let now = CACurrentMediaTime()
        guard now - lastLevelSentAt >= 0.05 else { return }
        guard let samples = buffer.floatChannelData?[0] else { return }
        let count = Int(buffer.frameLength)
        guard count > 0 else { return }
        lastLevelSentAt = now
        var sum: Float = 0
        for index in 0..<count {
            let sample = samples[index]
            sum += sample * sample
        }
        let rms = (sum / Float(count)).squareRoot()
        let decibels = 20 * log10(max(rms, 0.000_001))
        let level = min(1, max(0, (decibels + 50) / 40))
        DispatchQueue.main.async { [weak self] in
            guard let self, self.activeRecognitionId == recognitionId else { return }
            self.notifyListeners("audioLevel", data: ["level": Double(level), "sessionId": sessionId])
        }
    }

    @objc public func stop(_ call: CAPPluginCall) {
        guard let command = nextSpeechCommand(matching: call.getString("sessionId")) else {
            call.resolve()
            return
        }
        DispatchQueue.main.async { [weak self] in
            if let self, self.isCurrentSpeechCommand(command) {
                self.finishRecognition()
            }
            call.resolve()
        }
    }

    @objc public func cancel(_ call: CAPPluginCall) {
        guard let command = nextSpeechCommand(matching: call.getString("sessionId")) else {
            call.resolve()
            return
        }
        DispatchQueue.main.async { [weak self] in
            if let self, self.isCurrentSpeechCommand(command) {
                self.stopRecognition(notify: true)
            }
            call.resolve()
        }
    }

    @objc private func handleAppDidEnterBackground() {
        stopForLifecycleChange()
    }

    @objc private func handleAudioSessionInterruption(_ notification: Notification) {
        guard
            let rawValue = notification.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt,
            AVAudioSession.InterruptionType(rawValue: rawValue) == .began
        else {
            return
        }
        stopForLifecycleChange()
    }

    private func stopForLifecycleChange() {
        let command = nextSpeechCommand()
        DispatchQueue.main.async { [weak self] in
            guard let self,
                  self.isCurrentSpeechCommand(command),
                  self.audioEngine?.isRunning == true || self.recognitionTask != nil else {
                return
            }
            self.stopRecognition(notify: true, interrupted: true)
        }
    }

    private func finishRecognition() {
        guard let recognitionId = activeRecognitionId, recognitionTask != nil else {
            stopRecognition(notify: true)
            return
        }
        if gracefulStopTimeout != nil { return }
        // Stop microphone input now; keep this task alive for its final words.
        stopAudioInput()
        recognitionTask?.finish()
        let timeout = DispatchWorkItem { [weak self] in
            guard let self, self.activeRecognitionId == recognitionId else { return }
            self.stopRecognition(notify: true)
        }
        gracefulStopTimeout = timeout
        DispatchQueue.main.asyncAfter(deadline: .now() + 2.5, execute: timeout)
    }

    private func stopAudioInput() {
        if let audioEngine, audioEngine.isRunning {
            audioEngine.stop()
        }
        if tapInstalled, let audioEngine {
            audioEngine.inputNode.removeTap(onBus: 0)
            tapInstalled = false
        }
        if !audioInputEnded {
            audioInputEnded = true
            recognitionRequest?.endAudio()
        }
        if previousAudioCategory != nil {
            try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
            restoreAudioCategory()
        }
    }

    private func stopRecognition(notify: Bool, cancelTask: Bool = true, interrupted: Bool = false) {
        // A cancelled task can report results after the next recording has started.
        let sessionId = activeClientSessionId
        activeRecognitionId = nil
        activeClientSessionId = nil
        gracefulStopTimeout?.cancel()
        gracefulStopTimeout = nil
        stopAudioInput()
        if cancelTask { recognitionTask?.cancel() }
        recognitionTask = nil
        recognitionRequest = nil
        tapLock.lock()
        tapRequest = nil
        tapLock.unlock()
        keepListening = false
        committedTranscript = ""
        segmentTranscript = ""
        taskRestarts = []
        if notify, let sessionId {
            notifyListeners("listeningState", data: ["status": interrupted ? "interrupted" : "stopped", "sessionId": sessionId])
        }
    }

    /// The web view plays Hint's spoken reply through this app's audio session, so the
    /// record-only category must not outlive dictation or the voice reply stays silent.
    private func restoreAudioCategory() {
        guard let previous = previousAudioCategory else { return }
        previousAudioCategory = nil
        let session = AVAudioSession.sharedInstance()
        if previous.category == .record {
            try? session.setCategory(.playback, mode: .spokenAudio, options: [])
        } else {
            try? session.setCategory(previous.category, mode: previous.mode, options: previous.options)
        }
    }
}

@objc(HintBridgeViewController)
class HintBridgeViewController: CAPBridgeViewController {
    // Capacitor reads the phone orientation list even in a narrow iPad window.
    override var supportedInterfaceOrientations: UIInterfaceOrientationMask {
        UIDevice.current.userInterfaceIdiom == .pad ? .all : super.supportedInterfaceOrientations
    }

    private var padLayout: HintPadLayout?

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        padLayout?.update()
    }

    override func capacitorDidLoad() {
        if UIDevice.current.userInterfaceIdiom == .pad, let webView {
            padLayout = HintPadLayout(webView)
        }
        bridge?.registerPluginInstance(HintSpeechRecognitionPlugin())
        bridge?.registerPluginInstance(HintFailureReportPlugin())
        bridge?.registerPluginInstance(HintDeviceCredentialPlugin())
        bridge?.registerPluginInstance(HintPhotoLibraryPlugin())
        bridge?.registerPluginInstance(HintScreenshotPlugin())
        bridge?.registerPluginInstance(HintDailyReminderPlugin())
        #if DEBUG
        bridge?.registerPluginInstance(HintRoomStorePlugin())
        #endif
    }
}

// Ask the window for its size class. A wide phone and a compact iPad window
// must both keep the phone layout, even on an external display.
private final class HintPadLayout: NSObject, WKScriptMessageHandler {
    private weak var webView: WKWebView?
    private var lastRegular: Bool?
    private var lastWindowed = false

    init(_ webView: WKWebView) {
        self.webView = webView
        super.init()
        webView.configuration.userContentController.add(self, name: "hintPadLayout")
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame else { return }
        // Every new document needs the current value, including after a reload.
        lastRegular = nil
        update()
    }

    func update() {
        guard let webView else { return }
        let regular = webView.traitCollection.horizontalSizeClass == .regular
        let windowed: Bool
        if #available(iOS 26.0, *), let scene = webView.window?.windowScene {
            windowed = scene.coordinateSpace.bounds.size != scene.screen.bounds.size
        } else {
            windowed = false
        }
        guard regular != lastRegular || windowed != lastWindowed else { return }
        lastRegular = regular
        lastWindowed = windowed
        webView.evaluateJavaScript("""
            document.documentElement.toggleAttribute('data-hint-ipad-windowed', \(windowed));
            window.dispatchEvent(new CustomEvent('hint:ipad-width', {detail: \(regular)}))
            """)
    }
}
