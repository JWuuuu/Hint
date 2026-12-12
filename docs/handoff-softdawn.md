HOLD: needs Jack's approval before merge

# Soft Dawn

| Git | Revision |
| --- | --- |
| Base of `candidate/hint-iphone-2026-12-11` at checkout | `05dcee1a260cb9a1246ed22df6c84c97258588ed` |
| Fix and tests | `7a57ccce4d230c40de825fa82935754437fa8521` |
| Local branch | `job/softdawn-1212` in `hint-softdawn` |

Soft Dawn is free again, between Star Field and Deep Sea. A saved `dawn` stays `dawn`. Ivory Gate and Dawn Mirror use it again. An explicit `dunes` stays Sand Dunes. The other rooms retain their order and access. The `moon` and `jade` migrations are unchanged. Nothing was merged, pushed or deployed.

## Changed files

All six paths below are relative to `artifacts/hint/src/modules/`. The only other tracked file is this handoff, `docs/handoff-softdawn.md`.

| File | Change |
| --- | --- |
| `tarot/logic/roomBackgrounds.ts` | Make `dawn` free and remove its fallback to `dunes`. |
| `tarot/components/TarotRoomFlow.tsx` | Use `dawn` for the Ivory Gate ID, surface and glow. |
| `hold/useHoldFlow.ts` | Use `dawn` for Dawn Mirror. |
| `tarot/logic/roomBackgrounds.test.ts` | Check the free and unlocked lists in order, plus retired IDs. |
| `tarot/components/RoomStorePanel.test.tsx` | Expect seven free rooms. |
| `tarot/components/TarotRoomFlow.component.test.tsx` | Cover saved preferences, the selected Dawn Mirror swatch, picker saves, previews and a reopened Soft Dawn reading. |

## Verification

| Check | Result |
| --- | --- |
| Regression on the base | All three targeted cases caught the problem. Loading a saved room, showing the Dawn Mirror selection and saving the Soft Dawn swatch all failed before the fix and passed afterward. |
| Tarot, hold, readings, feedback, speech recognition and app lifecycle | 796 tests passed in 50 files. [Test log](../.local/softdawn/logs/tests.log) |
| Type checks | Shared libraries, Hint and API passed `pnpm run typecheck`. [Log](../.local/softdawn/logs/typecheck.log) |
| iOS bundle | Mobile build, Capacitor copy, native asset comparison and static iOS preflight passed. All 763 files in the app bundle matched the mobile build before and after. |
| Xcode and Simulator | The iPhone 18 Pro and iPad (A16) ran both builds in bright and dark. All 40 requested captures passed the screen, theme and background checks. The 20 original screenshots and base commit passed the backup checksum check. |

On each updated Simulator, the picker started on Star Field. Selecting Soft Dawn and pressing Save room reopened the question with `dawn` still saved. The base showed Sand Dunes for that stored preference. Both builds opened the same saved Soft Dawn letter in the room and History.

The captures use a separate Debug app identifier, an offline test account and a fictional saved reading of The Star. A Simulator-only helper drove the real app controls and captured the app window without system chrome. The reading was reopened locally. No live reading was generated. Ivory Gate is an internal preset, so its screenshot shows its declared background and Dawn Gate card back in the live preview. No capture code was committed. No browser or physical device was used.

## For Jack to review

**Soft Dawn already differs from `624e99a`.** [Compare the question and reading in both themes](../.local/softdawn/Soft-Dawn-Comparison.jpg). The older question had a cream gradient in both themes. The current one uses peach and cream in bright mode and plum in dark mode. The older dark reading used a purple constellation background. The current reading uses the room surface. The question's stars changed from a repeating white and gold pattern at 28% opacity to edge specks at 18%. The gold glow value is unchanged. This fix leaves the existing colours, gradients and stars alone.

**Night Garden still says six backgrounds stay free.** The picker now offers seven. The five translations in `RoomStorePanel.tsx` and the matching copy assertion remain untouched. These [bright](../.local/softdawn/offer/iphone/bright-picker.png) and [dark](../.local/softdawn/offer/iphone/dark-picker.png) captures use a separate build with the optional price study enabled. No answer was submitted.

**Scrolled iPhone picker.** At the scroll position that shows the entire grid, the floating navigation can cover part of the heading above it. The [before](../.local/softdawn/before/iphone/bright-picker.png) and [after](../.local/softdawn/after/iphone/bright-picker.png) captures show this. The layout is unchanged.

## Screenshots

The full-size PNGs and checksums are local to `hint-softdawn/.local/softdawn/`. Keep that folder with the checkout. [Base commit](../.local/softdawn/before/base-commit.txt) · [Backup checksums](../.local/softdawn/before/SHA256SUMS) · [After checksums](../.local/softdawn/after/SHA256SUMS)

| Before and after | Bright | Dark |
| --- | --- | --- |
| iPhone 18 Pro | [Five views](../.local/softdawn/Soft-Dawn-iphone-bright.jpg) | [Five views](../.local/softdawn/Soft-Dawn-iphone-dark.jpg) |
| iPad (A16) | [Five views](../.local/softdawn/Soft-Dawn-ipad-bright.jpg) | [Five views](../.local/softdawn/Soft-Dawn-ipad-dark.jpg) |

The reference column uses the mobile interface from `624e99ad149f245d187ef245c0349c41125acc79` in the same iPhone test shell.

| View | Theme | iPhone before | iPhone after | iPad before | iPad after | iPhone 624e99a |
| --- | --- | --- | --- | --- | --- | --- |
| Room picker | Bright | [PNG](../.local/softdawn/before/iphone/bright-picker.png) | [PNG](../.local/softdawn/after/iphone/bright-picker.png) | [PNG](../.local/softdawn/before/ipad/bright-picker.png) | [PNG](../.local/softdawn/after/ipad/bright-picker.png) | [PNG](../.local/softdawn/reference/iphone/bright-picker.png) |
| Room picker | Dark | [PNG](../.local/softdawn/before/iphone/dark-picker.png) | [PNG](../.local/softdawn/after/iphone/dark-picker.png) | [PNG](../.local/softdawn/before/ipad/dark-picker.png) | [PNG](../.local/softdawn/after/ipad/dark-picker.png) | [PNG](../.local/softdawn/reference/iphone/dark-picker.png) |
| Question | Bright | [PNG](../.local/softdawn/before/iphone/bright-question.png) | [PNG](../.local/softdawn/after/iphone/bright-question.png) | [PNG](../.local/softdawn/before/ipad/bright-question.png) | [PNG](../.local/softdawn/after/ipad/bright-question.png) | [PNG](../.local/softdawn/reference/iphone/bright-question.png) |
| Question | Dark | [PNG](../.local/softdawn/before/iphone/dark-question.png) | [PNG](../.local/softdawn/after/iphone/dark-question.png) | [PNG](../.local/softdawn/before/ipad/dark-question.png) | [PNG](../.local/softdawn/after/ipad/dark-question.png) | [PNG](../.local/softdawn/reference/iphone/dark-question.png) |
| Reading | Bright | [PNG](../.local/softdawn/before/iphone/bright-reading.png) | [PNG](../.local/softdawn/after/iphone/bright-reading.png) | [PNG](../.local/softdawn/before/ipad/bright-reading.png) | [PNG](../.local/softdawn/after/ipad/bright-reading.png) | [PNG](../.local/softdawn/reference/iphone/bright-reading.png) |
| Reading | Dark | [PNG](../.local/softdawn/before/iphone/dark-reading.png) | [PNG](../.local/softdawn/after/iphone/dark-reading.png) | [PNG](../.local/softdawn/before/ipad/dark-reading.png) | [PNG](../.local/softdawn/after/ipad/dark-reading.png) | [PNG](../.local/softdawn/reference/iphone/dark-reading.png) |
| Ivory Gate | Bright | [PNG](../.local/softdawn/before/iphone/bright-ivory-gate.png) | [PNG](../.local/softdawn/after/iphone/bright-ivory-gate.png) | [PNG](../.local/softdawn/before/ipad/bright-ivory-gate.png) | [PNG](../.local/softdawn/after/ipad/bright-ivory-gate.png) | [PNG](../.local/softdawn/reference/iphone/bright-ivory-gate.png) |
| Ivory Gate | Dark | [PNG](../.local/softdawn/before/iphone/dark-ivory-gate.png) | [PNG](../.local/softdawn/after/iphone/dark-ivory-gate.png) | [PNG](../.local/softdawn/before/ipad/dark-ivory-gate.png) | [PNG](../.local/softdawn/after/ipad/dark-ivory-gate.png) | [PNG](../.local/softdawn/reference/iphone/dark-ivory-gate.png) |
| Saved History | Bright | [PNG](../.local/softdawn/before/iphone/bright-history.png) | [PNG](../.local/softdawn/after/iphone/bright-history.png) | [PNG](../.local/softdawn/before/ipad/bright-history.png) | [PNG](../.local/softdawn/after/ipad/bright-history.png) | [PNG](../.local/softdawn/reference/iphone/bright-history.png) |
| Saved History | Dark | [PNG](../.local/softdawn/before/iphone/dark-history.png) | [PNG](../.local/softdawn/after/iphone/dark-history.png) | [PNG](../.local/softdawn/before/ipad/dark-history.png) | [PNG](../.local/softdawn/after/ipad/dark-history.png) | [PNG](../.local/softdawn/reference/iphone/dark-history.png) |
