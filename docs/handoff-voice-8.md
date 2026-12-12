# Voice for the private demo

Branch `job/voice-8-1212` starts at `22dd694`. Voice behavior is in `cfb3b5f`. The Simulator fixes are in `088fafe`, `2f1e444` and `f1705f2`. The branch stays local. No deployment or installation on a physical phone.

**Scan App Features can merge `job/voice-8-1212` for the private demo.** The [previous voice score](quality-goal.md) was 6.5/10. The demo estimate is 8/10 based on automated checks and Simulator review. Live audio and system prompts need a phone before release.

## What changed

* The microphone and speech permissions are checked again on each attempt. A denial prevents recording fallback. Settings instructions name both permissions in all five languages. A system permission sheet can briefly make the app inactive, so recording now listens for actual backgrounding and audio interruptions.
* Calls, backgrounding and Pause turn off capture and keep the words already recognized. The next tap on Resume continues from those words. The microphone stays off on return to the app. Ending the conversation discards an unfinished turn.
* Full-screen voice previously sent any partial transcript after 1.2 seconds. Now iOS adds punctuation where supported. A sentence ending in punctuation gets three seconds of quiet before sending. An unfinished thought gets a full minute, then pauses without sending. Send works immediately. The five-minute cap stops a noisy session. The optional recording fallback only has sound levels before transcription, so it uses a three-second pause after speech.
* The full-screen controls label Send, make room for the transcript and show one recovery message. Processing speech and preparing playback have separate labels. A failed turn offers Resend question and Use text. A playback failure can replay the answer without sending the question again.
* The first large-text run showed the guide crossing the paused title and the draft below the visible panel. The guide now stays within its own slot and follows the panel as the transcript grows. Opening the transcript replaces the secondary instructions. The status, any recovery message and the controls stay available. Larger text uses the existing control and caption sizes for those labels and keeps body scaling inside the transcript.

## Verification

| Check | Result |
| --- | --- |
| Targeted app tests | 339 passed in 18 files, including Ask, Tarot, full-screen playback, dictation, native event handling, recording fallback, lifecycle, paused draft visibility, guide positioning and translations. Test doubles supplied speech, audio and server responses. |
| Failure coverage | Separate microphone and speech denials followed by access, interrupted calls, background and visibility, mid-sentence pauses, an exact minute of silence with and without words, stale callbacks during Stop, retry taps, a failed spoken answer and recovery. |
| Type checks | Shared declarations, app TypeScript and all iOS Swift sources passed. The arm64 Debug executable linked against the iOS 27.2 Simulator SDK with the app's crash marker and Capacitor frameworks. |
| Mobile bundle | Mobile build, iOS sync, 768 matching assets and static iOS preflight passed. SHA-256 `a9a4ce7d18e639d00206a97a8b26a4a1d883fb1fb3ced3f0dc0fbfccff838a41`. The build emitted chunk-size warnings. Unit tests lack canvas rendering. |
| Simulator review | Reviewed [40 before and after pairs](review-voice-8/README.md) in English. Both devices, both themes, standard and largest text. The guide stays clear of the status, the paused draft is visible and all actions fit. |

## Simulator notes

The voice clock stops on Pause. It previously froze the mascot at its old size over the title when the draft opened. The voice layout now moves the mascot immediately. A regression test uses the SE's actual change from 233 to 114 points. The layout observer follows the guide when the panel moves without changing the guide's size.

At the largest size on SE the transcript follows the latest words. The [retry](review-voice-8/iphone-se/largest/after/light-retry.jpg) and [transcript](review-voice-8/iphone-se/largest/after/dark-transcript.jpg) views can show part of an earlier line at the top of the scroll box. Scroll up for the beginning. The status, recovery text and controls stay outside that box.

## Phone checks

1. In Ask, deny Microphone, then Speech Recognition separately. Restore access in Settings. Tap Resume and confirm the microphone starts once.
2. Dictate for over 45 seconds. Pause in the middle, accept a call, and background the app in separate runs. Confirm the mic turns off and the draft survives. Return and resume without duplicating any words.
3. Leave an unfinished thought quiet for 60 seconds. Confirm nothing was sent. Finish a question naturally in English and Chinese. Check automatic punctuation, Send, speaker and Bluetooth output.
4. Disconnect during a question. Reconnect, tap Resend twice quickly, then verify one exchange in the transcript and the original Ask or Tarot chat. Repeat with a playback-only failure.
