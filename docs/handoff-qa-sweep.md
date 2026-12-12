# Private demo visual review

**Partial review.** The iPhone SE run saved 58 baseline images. The Mac locked before the next run and stayed locked. No post-change screenshot has been accepted. The iPhone 18 Pro Max and the full screen walkthrough are still open. The [accessibility estimate](quality-goal.md) remains 6/10 as a proxy for large-text QA. There was no separate visual sweep score.

This checkout is `hint-qa-sweep` on `job/qa-sweep-1212` from `22dd694`. Scan App Features owns integration.

## What was visible

Xcode 27.2 launched a separate Debug app on the iOS 27.2 iPhone SE (2nd generation) Simulator at 375 × 667 pt. It used the actual app components, synthetic local profiles and responses, with remote requests blocked. Its UIKit window captured both themes at the largest accessibility size. UIKit reported a 53 pt body. The current app measured a scale of 53/17. The earlier build predates this text scaling.

The run produced 16 images from `9a5361f`, 16 from the current Today fixture, 12 from Daily and 14 from Opening. The first early-build light Today image was mid-animation, so 57 frames are usable. This directory contains the relevant problem views and two older reference shots. The feature branches retain their full usable sets.

| Finding on SE | Light | Dark | Follow-up |
| --- | --- | --- | --- |
| The dock mascot appears on top of the check-in stats. | [Calendar](qa-sweep/iphone-se/largest/light-today-calendar.jpg) | [Calendar](qa-sweep/iphone-se/largest/dark-today-calendar.jpg) | Today pauses the mascot while the dialog owns the screen. |
| The same overlap remains offline. | [Offline](qa-sweep/iphone-se/largest/light-today-offline-calendar.jpg) | [Offline](qa-sweep/iphone-se/largest/dark-today-offline-calendar.jpg) | Verify the bottom Retry action after scrolling. |
| An opened letter wraps into a narrow column beside the card. | [Opened](qa-sweep/iphone-se/largest/light-today-opened.jpg) | [Opened](qa-sweep/iphone-se/largest/dark-today-opened.jpg) | Check the rest of the letter by scrolling. Centre composition stays in place. |
| Yesterday and Tomorrow break inside words. | [Dates](qa-sweep/iphone-se/largest/light-daily-day.jpg) | [Dates](qa-sweep/iphone-se/largest/dark-daily-day.jpg) | Daily fits whole date cells. Check the captions at both sizes. |
| December and the date range use too much vertical space. | [Month](qa-sweep/iphone-se/largest/light-daily-month-count.jpg) · [Week](qa-sweep/iphone-se/largest/light-daily-week-empty.jpg) | [Month](qa-sweep/iphone-se/largest/dark-daily-month-count.jpg) · [Week](qa-sweep/iphone-se/largest/dark-daily-week-empty.jpg) | Daily uses compact date captions. |
| Suggest and Avoid split midword. | [Advice](qa-sweep/iphone-se/largest/light-daily-signals.jpg) | [Advice](qa-sweep/iphone-se/largest/dark-daily-signals.jpg) | Daily uses caption sizing for these labels. |
| Hint touches the greeting. | [Welcome](qa-sweep/iphone-se/largest/light-opening-welcome.jpg) | [Welcome](qa-sweep/iphone-se/largest/dark-opening-welcome.jpg) | Opening reserves space under the greeting. |
| The code and birthday fields start below the fold. | [Code](qa-sweep/iphone-se/largest/light-opening-tester.jpg) · [Birthday](qa-sweep/iphone-se/largest/light-opening-birthday.jpg) | [Code](qa-sweep/iphone-se/largest/dark-opening-tester.jpg) · [Birthday](qa-sweep/iphone-se/largest/dark-opening-birthday.jpg) | Opening adjusts the input widths. Confirm access while scrolling with the keyboard open. |
| A long draft obscures the lower suggestions in the earlier SE review. | [Question](qa-sweep/prior-se/bright-question-scroll.jpg) | [Question](qa-sweep/prior-se/dark-question-scroll.jpg) | The two prior images come from [the overlap review](handoff-overlap.md). They are not new captures or after evidence for this change. |

## Fix and checks

Commit `68fe65b` places the iOS Tarot question field in its own row underneath the scrolling suggestions. The row includes the keyboard margin once and can scroll when a long warning or enlarged text needs more room. The field retains its five-line limit. No Tarot card positions, choices, spread behaviour, receipt art or Today, Daily and Astrology centre layouts changed. The Daily branch also edits the iOS stylesheet, in a separate section at the top of the file.

202 focused tests passed across 11 suites. The new component case checks short, multiline and over-limit input through the question screen with the keyboard open. TypeScript, mobile build, iOS copy, asset matching and static release checks passed. Vite warned about bundle size. All 768 files in the QA build matched SHA-256 `989b2170e5aa5c89c75c1ba2e3b83070e5dcdfa13ca57b2c05d1c9fb76a288bb`.

Separate unsigned arm64 Debug builds for both iPhone and iPad passed for Today, Daily, Voice, Opening, Receipt and QA. These builds used local copies of the iOS project and cached native frameworks and plugin objects. Each compiled app matched its branch's bundled assets. Daily had 769 files and the others had 768. Today used the existing iOS configuration with its own freshly built assets. These builds do not establish a signed installation or interaction results.

## Resume the Simulator review

The local, ignored capture project is `tmp/ios/App/HintSweep.xcodeproj`. It uses a separate bundle identifier. The prepared schemes are `Sweep` for maximum text and `StandardSweep` for default text. The capture executable linked for arm64 iOS Simulator. Both sets of 13 local fixture entry points have their scripts and styles in the bundle. Run each on Hint Overlap SE and iPhone 18 Pro Max. Let the app finish before replacing a run. From this checkout, `python3 tmp/collect.py` reads the window captures into `tmp/shots/se` and `tmp/shots/max`. Standard names have the additional `std-` prefix. Check the metadata for timeouts, expected theme, field size and actual content before accepting a pair. All drivers and local wiring stay outside the shipping target.

Review both appearances for entrance, welcome, access, consent, birthday, Today, check-in, Daily periods, Astrology, Rooms, Ask, full-screen voice, Tarot steps, receipt, History, saved detail, Journal, Animal Tarot, Compatibility, Dream, Profile, edit, Settings, storage, service choices and the five help pages. Check alternate states and scroll beyond the first screen. The first run covers only the baseline views described above. Use the current branch images for each changed feature. Revisit the combined app after integration.

A real phone is still needed for multiline typing with the actual keyboard, changes to Dynamic Type during use, VoiceOver order, audio interruptions and native permission and share sheets. No signing, physical installation, remote publication or live service changes were made here.
