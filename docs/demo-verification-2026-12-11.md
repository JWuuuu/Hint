# Hint private iPhone demo · December 11, 2026

**Decision**  Keep the build in internal testing. The main remaining risk is how a real phone handles a sleeping service, both on first use and when returning. A signed build, the live invitation flow and the complete reading journey still need device evidence.

## Latest changes

Five workers covered Ask, Journal, Profile, onboarding and Tarot in parallel. I handled History and tested the combined build. This pass changed 16 files and added 18 tests.

| Area | What changed | Check on a phone |
| --- | --- | --- |
| Ask and voice | If the service sends a startup page after voice closes, the connection message appears and the question stays editable. One retry adds one exchange. | Interrupt dictation and resume with a weak connection. |
| Journal | Invalid responses leave the draft and its retry key intact. Refresh failures retain cached entries. | Background during save, restart and retry. Check for one entry. |
| Profile | A photo that finishes processing late cannot replace a newer selection or appear on another local profile. | Pick two photos quickly and restore the constellation. |
| Onboarding | Hidden controls stay outside the focus order while Skip intro remains available. | Check VoiceOver, keyboard focus and Reduce Motion. |
| Tarot | A late save attaches only to its matching draw. A newer draw for the same question reopens its own cards. | Resume a reading after switching away and check History. |
| History | Invalid archive responses leave the last good list visible. Local deletion requires the server's HTTP 204 confirmation. | Exercise the failure path with disposable test records. |

## Returning to Daily

If a saved session encounters a startup page, a connection failure, a timeout or a 502, 503 or 504 response, Today and Daily can recover while the reader stays on the screen. The letter and the note share a public readiness check for up to two minutes, with one automatic retry per affected read. A manual retry remains available. Recovery leaves the card sealed and never submits a note, invite or reward claim.

A save clears the local draft only after a response confirms its date and text. An empty response, a startup page, another date or an older note leaves the draft available for Retry.

## Work by area

| Area | Change or result | What still needs observation |
| --- | --- | --- |
| Daily and Today | Next letter date and time use the phone's time zone. The assignment still resets at midnight UTC. Offline drafts recover, saves are serialized per owner and day, and returning to a failed draft offers Retry. | Reopen on a phone across the reset. Check for a single credit. |
| Enrollment and service | A new phone checks the configured HTTPS service before using a code. The app waits up to two minutes for readiness, shows a slow connection notice and sends the enrollment request only once per attempt. Existing credentials restore locally. | Test a cold host from a new phone on the actual network. Check reviewer access, invite limits and restore after restart. |
| History | The latest saved reading appears before totals. A new reader can start Tarot directly. Local records are labeled and Ask conversations count toward Questions. | Check a long archive and a returning offline reader at large text sizes. |
| Receipt | Font and image waits are bounded. An export that stalls can be retried. The denial message and retry action are brought into view. | Cancel native sharing, deny Photos, grant permission, then share a seven-card receipt. |
| Tarot | Decode the next selected face during the existing lead-in and defer gallery images. Keep the original spread geometry and timings. | Compare the first and later flips on the same physical phone. No measured device speedup yet. |
| Star readability | Remeasure text after scroll, font, image and theme changes. Keep full rays off measured text and pause work in a hidden page. | Check both appearances, Reduce Motion, text fields, scrolling and sustained heat. |
| Classic cards | Independent review of the separate generation job. Artwork remains outside the candidate. | At 4:17 pm Chicago time, 67 of 78 cards had recorded approval, 5 were composed, 3 failed and 3 were pending. Fourteen approved JPEGs differed from the latest proofs. Recheck the Seven of Cups wing and numeral treatment before accepting the finals. |

## Verification

The working copy is **hint-recovery** at base `0d2038ca0d48ec639077749266a813548fe000b0` plus local edits. The base commit alone does not contain these changes.

* 1,845 frontend tests passed together in 182 files. The failure and recovery tests used simulated service responses. The test environment does not implement full canvas rendering.
* A simulated 94-second startup restored a sealed letter with no additional enrollment. A separate test rendered Daily through the real query client with simulated HTTP responses. It recovered the prior note, retained a new draft after a failed save, then cleared it after the reader retried successfully. Neither test contacted the live server.
* All 21 script tests, TypeScript, launch checks, iOS source checks and mobile configuration passed. The mobile build still warns about large bundles.
* A temporary Capacitor iOS project received the final mobile build. All 568 assets matched. The asset manifest SHA-256 is `36737d6dcd67a289d678c69a65d5d16ad0f0bb7a501f6003f01e2161b84e0a2c`.
* The app's Swift files passed typechecking against the iPhoneOS 27.2 SDK and cached Capacitor frameworks. Xcode could not resolve packages because the execution environment denied the Swift package sandbox operation. No signed build or device installation was performed.
* At 3:52 pm Chicago time the deployed readiness endpoint showed the hosting startup page. It was still loading more than 90 seconds later. The public endpoints subsequently returned ready and ok in the browser. This establishes process and migration readiness at that moment. No tester code was spent. The command-line live check could not connect from its restricted environment.
* Local browser flow tests remain unverified. The host denied a local listener. The startup test now waits for a listening server before launching WebKit and uses a fictional enrolled reader.
* The original development checkout, hosting configuration and remote repositories were unchanged.

## Transfer and acceptance

The local file `tmp/demo-review/Hint-iPhone-demo-v3.patch` supersedes both earlier patches and contains all 95 application, script and test files changed from the original development revision `624e99ad149f245d187ef245c0349c41125acc79`. It excludes artwork, credentials, build products and handoff notes. Its SHA-256 is `c1d74f9486e85a957c43106b491c15c71c5e14311866eea4c0787d1539e58c7d`. The forward check passed against the original development checkout and the reverse check passed in the working copy. A replay against the clean base in a temporary Git index produced the same application tree as the reviewed files (`ae342bdca39e55d6b2e1818b2744eae3ff538740`). No patch was applied to the original checkout.

For the next authorized build, use the reviewed changes on their intended base and follow [the iPhone checklist](iphone-candidate.md). Review an actual clean revision before installation. The minimum acceptance run covers a fresh phone and an upgrade, wrong and valid codes, a saved letter after relaunch, Daily without an unwanted reveal, Ask and voice interruption, a full reading, History, and native sharing. Record failures and device details. Recheck the host after idle time and verify backup recovery, reviewer access and capacity before distributing to testers.
