# Opening and first launch

The [December 11 review](hint-readiness-2026-12-11.md) rated opening 7.5/10 and tester access 6.5/10. My estimate for opening is now **8/10, provisional** until the remaining Simulator comparisons and phone checks. Branch `job/opening-8-1212` starts at `22dd694`. Implementation is in `50f9b6d`.

## Changes

* Skip is available from the first frame. The mascot keeps its peek, jump and landing. Begin is available by 2.65 seconds even if rendering stalls. The welcome settles by 2.95 seconds, the alternate cinematic by 2.82 seconds. Reduce Motion skips the entrance.
* First launch makes an anonymous GET to `/api/readyz` without sending a code or profile. The initial check times out after five seconds. A ready response stays fresh for 15 seconds. All five locales distinguish a possible wake from a lost connection. Retry checks readiness without redeeming a code. Explore first stays available while connecting. The code survives connection failures. Only readiness checks repeat during the existing two-minute wait before enrollment.
* Tester entry accepts pasted fullwidth characters and separators. Birthday entry confirms the local date and identifies the invalid field, including impossible leap days and future dates. Large-text adjustments separate the greeting from the mascot, reduce code spacing and stack optional time and city fields.

## Evidence

* 198 focused app tests passed across 13 files, including first launch, invalid codes, retry, consent and completing setup without optional details. The test environment logged canvas warnings.
* 32 mascot director, entrance and transition tests passed with no skips. Launch timing checks, shared declaration build and app TypeScript checks passed.
* Mobile release bundle, Capacitor iOS sync and copy, native asset checks and static iOS release checks passed. All 768 assets matched. Vite warned about chunk size and third-party annotations.
* [iPhone SE before](opening-8/largest/iphone-se/before/) has 14 Simulator screenshots at 375 × 667 points, largest text (53 pt), light and dark. They show the entrance, welcome, tester, waking, birthday, invalid day and alternate launch using local fixtures. The greeting touches the mascot. The code and birthday controls are below the fold in these initial views. Layout measurements showed the code field and optional time exceeding their columns.

The Mac locked during capture. Missing comparisons include the SE after shots, iPhone 18 Pro Max before and after, and standard text on both devices in both themes. Large-text fixes still need visual confirmation. These checks used synthetic responses and did not exercise the live service or verify an installed update.

## On a phone

Use an isolated first launch to check a sleeping service, interruption and recovery with a real tester code, then confirm Keychain restoration. Check the keyboard, pasted codes, birthday controls, haptics and Reduce Motion.
