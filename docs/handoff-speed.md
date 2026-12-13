# Hint launch speed

**Ready for Scan App Features to review.** On branch `job/speed-1213`, the app changes and tests are in `6917fc9e` and the [iPhone and iPad comparisons](speed/README.md) are in `25c171d4`. The baseline is `882234c2`. Scan App Features owns integration. Nothing was merged, pushed or deployed.

**The entry script shrank 19.5% and packaged guide images shrank 65.4%. Faster launch remains unproven.** In the repeated comparison, the updated app took 155 ms longer to reach a usable welcome screen.

I rate this launch work **7/10 before and 7.5/10 after**. This is a local estimate for the private demo, separate from earlier project-wide performance reviews. The smaller welcome bundle, less work on startup and matching screens earn the half point. The timing results and lack of hardware measurements keep it below 8.

## Release Simulator timing

Each series used one warm-up followed by three measured launches. The table excludes warm-ups and shows independent medians in milliseconds. The probe tested whether Begin could receive a tap. Only the separate UIKit comparison build activated the button. The full interval includes native receipt of the timing message.

| Series | Process to navigation | Navigation to usable | Process to usable | Full range |
| --- | ---: | ---: | ---: | ---: |
| First baseline | 4623.3 | 370 | **5013.2** | 4861.5 to 5175.8 |
| First update | 9980.0 | 468 | **10647.1** | 10300.1 to 10835.2 |
| Repeated baseline | 4521.6 | 303 | **4816.6** | 4809.9 to 4909.3 |
| Repeated update | 4731.8 | 300 | **4971.7** | 4688.9 to 5041.0 |

The first update took more than twice as long as the first baseline. Most of that delay preceded WebView navigation. The same updated build produced a much shorter time in the repeat, so the first result was difficult to reproduce.

The repeated runs were closer together in time. The median full launch went from **4,816.6 to 4,971.7 ms**, an increase of **155.1 ms (3.2%)**. The ranges overlapped. The median WebView interval moved from 303 to 300 ms, a difference of just 3 ms. These samples cannot separate the effect of the app changes from Simulator and host variability. The next useful measurement is a hardware trace of the time before navigation, which accounts for most of the launch.

The isolated iOS App target used the same iPhone 18 Pro Max Simulator, iOS 27.2, cached Swift packages and Release settings throughout. The temporary SpeedRelease scheme ran without a debugger. Each launch started a new app process. The Simulator stayed booted and retained local app data and system caches. The first warm-up showed the full greeting. All other runs returned to the welcome screen with the greeting already seen and setup unfinished. No saved account, tester code or network response was required.

The native clock starts at the OS creation time for that PID, read from `kinfo_proc.kp_proc.p_starttime`. Navigation starts at `performance.timeOrigin`. The probe checks that Begin is enabled, outside any inert container, clear of the launch overlay and hit-testable at its center for two consecutive animation frames. The action area must reach 95% opacity. The WebView records its elapsed time and sends a message. The native receiver records the end time on receipt.

### All launches on December 13, 2026

| Series | Run | Start UTC | Process to navigation, ms | Navigation to usable, ms | Process to usable, ms |
| --- | --- | --- | ---: | ---: | ---: |
| First baseline | Warm-up | 21:21:41 | 9708.2 | 3155 | 12865.8 |
| First baseline | 1 | 21:22:15 | 4623.3 | 389 | 5013.2 |
| First baseline | 2 | 21:22:29 | 4903.5 | 271 | 5175.8 |
| First baseline | 3 | 21:22:54 | 4490.7 | 370 | 4861.5 |
| First update | Warm-up | 21:46:59 | 12515.1 | 905 | 13423.9 |
| First update | 1 | 21:47:24 | 10365.6 | 468 | 10835.2 |
| First update | 2 | 21:47:43 | 9980.0 | 666 | 10647.1 |
| First update | 3 | 21:48:05 | 9880.1 | 419 | 10300.1 |
| Repeated baseline | Warm-up | 21:48:50 | 5043.3 | 348 | 5392.4 |
| Repeated baseline | 1 | 21:49:10 | 4596.5 | 311 | 4909.3 |
| Repeated baseline | 2 | 21:49:19 | 4505.7 | 303 | 4809.9 |
| Repeated baseline | 3 | 21:49:30 | 4521.6 | 294 | 4816.6 |
| Repeated update | Warm-up | 21:49:52 | 4996.4 | 387 | 5385.0 |
| Repeated update | 1 | 21:50:05 | 4770.6 | 200 | 4971.7 |
| Repeated update | 2 | 21:50:16 | 4387.2 | 300 | 4688.9 |
| Repeated update | 3 | 21:50:27 | 4731.8 | 308 | 5041.0 |

## What changed

The app still checks for a previous crash on startup. Only a positive result loads the reporting dialog and its focus controls. Daily reminders load after a visible paint. Their settings sheet stays out of the welcome path. The old pointer tracker had no mounted consumer, so the app shell no longer starts two unused animation springs and three input listeners. The iOS speech plugin now creates its audio engine only after an active, authorized dictation request successfully activates its audio session. Early cancellation, interruptions and cleanup can run without creating the engine.

| Mobile bundle | Before bytes | After bytes | Change |
| --- | ---: | ---: | ---: |
| Entry JavaScript | 527,783 | 424,805 | −19.5% |
| English welcome JavaScript including idle imports | 829,326 | 736,555 | −11.2% |
| All JavaScript including the printer worker | 2,829,354 | 2,830,341 | +987 bytes |
| Packaged guide images | 3,860,848 | 1,335,552 | −65.4% |
| Guide images passed to the renderer | 3,860,848 | 969,761 | −74.9% |
| Bundled interface, all files | 122,133,938 | 119,609,631 | −2.1% |

These are raw file lengths. The welcome total counts each script once in the static dependencies of the entry, selected language, renderer, textures, tester form, native app and haptic bridges, screenshot listener and reminder sync. The baseline includes reminders in the entry. Total JavaScript grew slightly because code moved into separate files. The image figures measure encoded files, so they do not describe graphics memory or App Store download size.

The two study cards remain in the source library and are excluded from mobile. Daily already supplies its own card back. The renderer no longer uploads the two still images reserved for a failed animation. Three guide PNGs now use lossless WebP copies. Apple ImageIO and Core Graphics produced identical dimensions and premultiplied sRGB pixels for each pair. To regenerate the copies in `artifacts/hint/mascot-library/versions/v3.2/assets/mobile`, use `cwebp -exact -lossless -m 6 -q 100 NAME.png -o NAME.webp` for `letter-detail`, `expression-body` and `approved-rest`. Today, Daily and Astrology retain their layouts. The Tarot arc, spread and selection flow and Angelina’s receipt art are unchanged.

## Verification

* Node 24.23.0 and Vite 7.3.7 built both bundles with `vite build --mode mobile` and the same isolated URLs. The benchmark set `VITE_API_BASE_URL=https://api.invalid`, `VITE_HINT_PUBLIC_URL=https://hint.invalid` and `VITE_HINT_DOWNLOAD_URL=https://hint.invalid/download`. The probe blocked HTTP, HTTPS and API fetches before the app script ran. The temporary timing probe and separate bundle identifier are outside the committed app.
* The entry file comes from the module script in the generated `index.html`. It changed from `index-DQ9e58uB.js` to `index-DUSJN44K.js`. The installed Simulator copies matched the corresponding generated bundles by SHA-256 for every file except the instrumented HTML. There were 768 files before and 776 after. Rebuilding the updated app reproduced the same entry bytes.
* All 244 focused tests in 22 files passed, including the welcome, invalid-code path, reminders after a hidden launch, crash reporting, interrupted speech, guide fallback, language selection and screenshot handling. The test DOM lacks canvas rendering. TypeScript, launch timing locks, iOS source checks and the five-language mobile import checks passed. The separate release configuration check produced a 424,844-byte entry with longer URL strings. Existing dependency and source-map warnings remain.
* The [12 UIKit comparisons](speed/README.md) cover the welcome screen and activation of Begin on iPhone SE, iPhone 18 Pro Max, iPad (A16) and 13-inch iPad Pro. The iPads ran in both orientations. The visible text and bounds of 60 labeled elements matched. The comparison build was separate from the timed Release build.

Open checks include launch timing on a physical phone and on iPad, a returning profile’s Today screen, microphone startup and interruptions on hardware, memory, heat and sustained scrolling. Use a hardware run before making a release performance claim.
