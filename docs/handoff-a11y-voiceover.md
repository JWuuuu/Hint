# VoiceOver and accessibility

December 14, 2026 · `job/a11y-voiceover-1214` from `49b3637`

**Accessibility 6.5/10 before, 8/10 after for the private demo.** This assessment covers screen reader labels, reading order and Simulator evidence. It is not a certification. Ready for Scan App Features to merge the complete branch, including the silent test harness at `4d555ae2`.

## Changes

* History now gives each letter a single accessible name, preserving the localized title, date, category, local-save state, summary and applicable notices. The **Saved locally** caption now scales with the other controls at larger text sizes and uses the stronger text color. The entire preview remains the action target.
* Voice chat exposes one status to assistive technology. The decorative waveform no longer repeats it as an image. The microphone, transcript, send and end controls remain accessible.
* The Tarot room setup control identifies the current page. The old toggle suggested a second tap would close it, although the action only opens setup. Selection, spread, geometry and artwork are unchanged.
* The receipt printer's animation control describes its effect in all five languages. VoiceOver reads the sharing privacy note in document order, without adding it to every action. The visible receipt and artwork are unchanged.
* No Today, Daily or Astrology center changes.

## Simulator results

Three isolated Debug Simulator apps used the mobile bundle, offline data, a synthetic local reading, simulated microphone input and the largest Accessibility Dynamic Type size (53 pt iOS body, reported WebKit scale 53/17). Each baseline ran 22 screens in both themes on iPhone SE, iPhone 18 Pro Max and iPad (A16). All 132 baseline audits returned. Screens include welcome, tester code, service consent, Today, Daily, Astrology signs, Ask, voice conversation, History, Journal, Profile, Edit profile, Settings, About, Rooms, Tarot question, setup, selection, reveal, reading, receipt and share.

Each audit used `performAccessibilityAudit(for: .all)`. The handler collected each issue and continued the walk. An Xcode pass means the walk completed. The [audit and reading order record](a11y-voiceover/checks.csv) lists the elements in the order Xcode returned them, including nested static text. We excluded the 3 pt test checkpoint from the counts. It is absent from the shipping app.

The initial baseline sampled spoken focus. The Pro Max sometimes repeated the first utterance and the Simulator speech could be heard on the Mac. I stopped the speaking runs, switched off the two remaining active Simulator services, muted Simulator output and removed the speech service from the test harness. The completed follow-up runs used the accessibility element tree with speech off. No macOS accessibility settings were changed. The tree shows the sequence exposed by the app. It cannot establish how VoiceOver groups each swipe or restores focus after navigation.

I compared 52 matched screen states. All three Simulators covered History, voice, Tarot question, room setup, pick, reveal, receipt and screenshot share in light and dark. The Pro Max and iPad also repeated welcome. The iPad used the original landscape width of 1,180 pt. An additional portrait run is excluded from this comparison.

| Finding in matched states | Before | After |
| --- | ---: | ---: |
| Duplicate button traits | 6 | 0 |
| Small hit regions reported by XCTest | 80 | 74 |
| Potentially inaccessible text | 31 | 30 |
| Contrast alerts | 0 | 0 |
| Measured interactive web elements below 44 × 44 pt | 0 | 0 |

The History tree places Home before the latest letter and exposes its summary and saved status in a single link. Voice exposes the transcript switch and Back control before the listening status. Receipt and share expose Back, then the title and privacy reminder. Tarot exposes navigation before the step content. The native tree can list a link and its nested text separately.

## Open findings

The baseline produced 335 non-fixture alerts across devices and themes, counted per occurrence. Six were the duplicated printer trait, 294 concerned hit regions and 35 were possible inaccessible text. XCTest reported zero contrast failures. The light History status was still small beside the scaled date and category, so the larger text and darker ink address that visible gap.

* 286 hit alerts were WebKit static text, including noninteractive headings, captions and text inside links. The eight remaining hit alerts involved nested labels. On Pro Max, the Astrology disclosure label was 151 × 18 pt within a 364 × 45 pt disclosure. On iPad a 257 × 17 pt subtitle sat inside the 355 × 67 pt Manage saved history action on Profile, Edit and Settings. Every measured interactive web control in the fixture was at least 44 × 44 pt. The query measures element bounds, which cannot establish whether a neighbor intercepts a tap. Check the edges with VoiceOver on hardware.
* Text detection raised 20 flags during the animated Tarot reveal, six on welcome, six in voice, one each in Journal, Settings and receipt. These had no element reference. Verify the artwork and changing content by ear, including card identities after reveal. The protected center findings are static labels or labels inside larger actions. No missing center traits were reported.
* The 74 remaining matched hit warnings all refer to static text. The 30 text warnings concern animated reveal (20), voice (6) and welcome (4). Counts from animation frames vary. They still need manual review.
* At the largest text size the year wraps in the iPad History detail timestamp. Its wrap predates this work. In History on SE the larger preview requires scrolling. The before and after shots also caught different points in the mascot entrance and header fade.

## Evidence and repeatability

History has the visible type and color change. The folders contain the original pairs for all 52 states.

| Simulator | Theme | History before | History after | Additional evidence |
| --- | --- | --- | --- | --- |
| iPhone SE | light | [Before](a11y-voiceover/se/light-history-before.jpg) | [After](a11y-voiceover/se/light-history-after.jpg) | [All screen pairs](a11y-voiceover/se/) |
| iPhone SE | dark | [Before](a11y-voiceover/se/dark-history-before.jpg) | [After](a11y-voiceover/se/dark-history-after.jpg) | [All screen pairs](a11y-voiceover/se/) |
| iPhone 18 Pro Max | light | [Before](a11y-voiceover/max/light-history-before.jpg) | [After](a11y-voiceover/max/light-history-after.jpg) | [All screen pairs](a11y-voiceover/max/) |
| iPhone 18 Pro Max | dark | [Before](a11y-voiceover/max/dark-history-before.jpg) | [After](a11y-voiceover/max/dark-history-after.jpg) | [All screen pairs](a11y-voiceover/max/) |
| iPad (A16) | light | [Before](a11y-voiceover/pad/light-history-before.jpg) | [After](a11y-voiceover/pad/light-history-after.jpg) | [All screen pairs](a11y-voiceover/pad/) |
| iPad (A16) | dark | [Before](a11y-voiceover/pad/dark-history-before.jpg) | [After](a11y-voiceover/pad/dark-history-after.jpg) | [All screen pairs](a11y-voiceover/pad/) |

The captures are UIKit snapshots of the Simulator app window. They omit system chrome and the VoiceOver cursor. Frames can differ during animations. All text and sample readings are synthetic. No physical device, production API, browser, account change or upload was used.

The six affected Vitest files passed all 238 tests, including the new semantic checks. The app TypeScript check, Simulator Swift type check and fixture mobile build passed.

To repeat locally with installed dependencies, run `python3 artifacts/hint/scripts/a11y-voiceover/prepare.py SE` from the repository root. Choose `Max` or `Pad` for the other projects. Add `--focused` for the affected screens and welcome. The optional `--swift-cache` takes an existing local App directory with adjacent `packages` and `CapApp-SPM` directories, as used here. For matching iPad images, orient the Simulator in landscape before the walk. Open the printed temporary project, select the matching iOS 27 Simulator and run the Audit scheme with Product → Test. The target is Simulator-only and uses its own bundle identifier and storage. The Xcode test report attaches a JSON entry per screen. The app's Documents directory contains the matching window captures and size reports. Save those before another run on the same Simulator.

Hardware acceptance remains open for the rotor, touch exploration, focus return after dismissing a sheet, recording interactions and tap targets with text enlarged. Keep automated runs silent.
