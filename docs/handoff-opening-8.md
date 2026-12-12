# Opening and first launch

The [December 11 review](hint-readiness-2026-12-11.md) rated opening 7.5/10 and tester access 6.5/10. Opening now rates **8/10** for the private demo. Branch `job/opening-8-1212` starts at `22dd694`. Implementation is in `50f9b6d`.

**Scan App Features** can merge this branch. The Simulator review is complete.

## Changes

* Skip is available from the first frame. The mascot keeps its peek, jump and landing. Begin is available by 2.65 seconds even if rendering stalls. The welcome settles by 2.95 seconds, the alternate cinematic by 2.82 seconds. Reduce Motion skips the entrance.
* First launch makes an anonymous GET to `/api/readyz` without sending a code or profile. The initial check times out after five seconds. A ready response stays fresh for 15 seconds. All five locales distinguish a possible wake from a lost connection. Retry checks readiness without redeeming a code. Explore first stays available while connecting. The code survives connection failures. Only readiness checks repeat during the existing two-minute wait before enrollment.
* Tester entry accepts pasted fullwidth characters and separators. Birthday entry confirms the local date and identifies the invalid field, including impossible leap days and future dates. Large-text adjustments separate the greeting from the mascot, reduce code spacing and stack optional time and city fields.

## Evidence

* 198 focused app tests passed across 13 files, including first launch, invalid codes, retry, consent and completing setup without optional details. The test environment logged canvas warnings.
* 32 mascot director, entrance and transition tests passed with no skips. Launch timing checks, shared declaration build and app TypeScript checks passed.
* Mobile release bundle, Capacitor iOS sync and copy, native asset checks and static iOS release checks passed. All 768 assets matched. Vite warned about chunk size and third-party annotations.
* [All 72 paired comparisons](opening-8/README.md) cover the iPhone SE (2nd generation, 375 × 667 pt) and iPhone 18 Pro Max (440 × 956 pt) in light and dark. At standard text there are eight states per theme. Largest text adds two scrolled views per theme. The 144 captures use the app components in an isolated iOS 27.2 Simulator target with local test data and no live service requests.

I reviewed every pair. The greeting clears the mascot at 53 pt. The last digit of the tester code now fits on the SE. Retry and Explore first remain accessible when the server is waking. The valid leap date is confirmed and an invalid date is flagged beside the date controls. At maximum text the SE still requires scrolling to reach the code, optional fields and bottom actions. Screenshots show Skip in the opening and the alternate launch. The automated timing checks cover duration.

## On a phone

Use an isolated first launch to check a sleeping service, interruption and recovery with a real tester code, then confirm Keychain restoration. Check the keyboard, pasted codes, birthday controls, haptics and Reduce Motion.
