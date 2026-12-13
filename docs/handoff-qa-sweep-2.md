# QA sweep 2

**Scan App Features can merge `job/qa-sweep-2-1213` from `882234c`.** Check the tablet help frame with `job/ipad-screens-1213` after integration. The two jobs were verified separately. No merge or push was performed.

**Visual assessment went from 7.6 to 8.3 out of 10.** The main improvements are legible prompts and reachable controls at the largest phone size, better use of tablet width in Journal and Dream, and an uncropped iPad Share preview. This is a review score for the sampled app states. Small text and wrapping remain in the three protected centres and several other screens.

[Findings, owners and walkthrough](qa-sweep-2/README.md) · [140 full-resolution comparisons](qa-sweep-2/pairs.md)

## Evidence

The 80 contact sheets cover 16 combinations. Both iPhone SE and iPhone 18 Pro Max ran in light and dark at standard and largest text. Both iPad A16 and iPad Pro 13 ran in light and dark in portrait and landscape. The captured body sizes were 17 pt and 53 pt, with a measured 3.118 scale at the largest setting. Frames with a missing large text scale or the wrong Tarot stage were discarded and replaced.

The review includes 976 primary frames, 282 extra states and 190 revised frames, including 50 end or scroll checks. There are 1,448 distinct source frames. Each change has a before and after comparison. Enlarged Tarot text was checked on both phones in both themes. In the final captures, the empty question has no vertical overflow, the filled field scrolls to the last words and Help and Information wraps between words.

The isolated iOS Simulator build used local mobile bundles and the app's route components. It exercised opening, a sample tester code and birthday, consent, Today, Daily, all six Astrology tabs, Ask text and voice, Tarot through the reading, History, Journal, Profile editing, Settings, help, receipt and the in-app Share preview. A local fixture supplied the server responses, saved content, speech events and keyboard inset. Some Tarot phases resumed from a saved state. This checks the screens without validating a live invite, a continuous finger gesture through every card or the system share sheet.

## Checks and limits

The mobile build and TypeScript check passed. All 430 tests in 36 targeted suites passed, including Journal save and recovery, help navigation, mobile sizing, Tarot, receipt and share. After the last typography adjustments, all 100 focused Tarot and sizing tests and 32 help tests passed again. The build still warns about a chunk over 500 kB. The test environment logged the canvas stub warning.

No Today, Daily or Astrology centre, Tarot arc, spread, selection flow or receipt art changed. Send the linked centre issues to the layout teammate. Jack should check real tester activation, live data, VoiceOver and keyboard focus, mascot movement, microphone interruptions, Photos permissions and native share cancellation on a device. No physical phone or live service was used.
