# Voice for the private demo

Branch `job/voice-8-1212` starts at `22dd694`. Implementation and regression tests are in `cfb3b5f`. The branch is local for Scan App Features to integrate. No deployment or device installation.

**Readiness estimate: 6.5/10 before, 7.5/10 pending device evidence.** [The existing review](quality-goal.md) gives voice a 6.5. The microphone, interruption and recovery paths still need a real phone to verify an 8.

## What changed

* The microphone and speech permissions are checked again on each attempt. A denial prevents recording fallback. Settings instructions name both permissions in all five languages. A system permission sheet can briefly make the app inactive, so recording now listens for actual backgrounding and audio interruptions.
* Calls, backgrounding and Pause turn off capture and keep the words already recognized. The next tap on Resume continues from those words. The microphone stays off on return to the app. Ending the conversation discards an unfinished turn.
* Full-screen voice previously sent any partial transcript after 1.2 seconds. Now iOS adds punctuation where supported. A sentence ending in punctuation gets three seconds of quiet before sending. An unfinished thought gets a full minute, then pauses without sending. Send works immediately. The five-minute cap stops a noisy session. The optional recording fallback only has sound levels before transcription, so it uses a three-second pause after speech.
* The full-screen controls label Send, make room for the transcript and show one recovery message. Processing speech and preparing playback have separate labels. A failed turn offers Resend question and Use text. A playback failure can replay the answer without sending the question again.

## Verification

| Check | Result |
| --- | --- |
| Targeted app tests | 284 passed in 17 files, including Ask, Tarot, full-screen playback, dictation, native event handling, recording fallback, lifecycle and translations. Test doubles supplied speech, audio and server responses. |
| Failure coverage | Separate microphone and speech denials followed by access, interrupted calls, background and visibility, mid-sentence pauses, an exact minute of silence with and without words, stale callbacks during Stop, retry taps, a failed spoken answer and recovery. |
| Type checks | Shared declarations, app TypeScript and all iOS Swift sources passed. The arm64 Debug executable linked against the iOS 27.2 Simulator SDK with the app's crash marker and Capacitor frameworks. |
| Mobile bundle | Mobile build, iOS sync, 768 matching assets and static iOS preflight passed. SHA-256 `ce80177c66dc141b95f3420e685ff6b897308104109952a06d8177496be5caf6`. The build emitted chunk-size warnings. Unit tests lack canvas rendering. |
| Simulator review | Pending. Before and after mobile fixtures are prepared in the local worktree under `tmp/screens/`. The Mac locked before the voice captures ran. No screenshot or installed-app result is claimed. |

## Phone checks

1. In Ask, deny Microphone, then Speech Recognition separately. Restore access in Settings. Tap Resume and confirm the microphone starts once.
2. Dictate for over 45 seconds. Pause in the middle, accept a call, and background the app in separate runs. Confirm the mic turns off and the draft survives. Return and resume without duplicating any words.
3. Leave an unfinished thought quiet for 60 seconds. Confirm nothing was sent. Finish a question naturally in English and Chinese. Check automatic punctuation, Send, speaker and Bluetooth output.
4. Disconnect during a question. Reconnect, tap Resend twice quickly, then verify one exchange in the transcript and the original Ask or Tarot chat. Repeat with a playback-only failure.
