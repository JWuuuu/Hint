# iPad screens

Ready for Scan App Features to merge `job/ipad-screens-1213` from `882234c`.

**iPad layout score · 6.5/10 before, 8.3/10 after.** The original help pages used a phone-width column, History hid filters and the Ask welcome screen left excess space above the composer. The new panes put related links in view and keep reading widths manageable. This is a visual assessment at standard text size. Long translations and real keyboard use still need validation.

## What changed

All shipped edits are in [the native iPad stylesheet](../artifacts/hint/src/lib/mobile/ipad.css). UIKit must identify a regular-width iPad before the rules apply.

* History keeps the list and letter independently scrollable. Filters wrap and the archive can show shortcuts side by side when no letter is selected.
* Profile, Settings and the editor share a narrower navigation pane. Name and birthday share a row when the form has at least 30 rem of usable width. Save and Cancel remain in reading order.
* Ask centres the welcome card, keeps starters alongside the introduction in landscape and constrains longer messages and the composer together.
* About, Contact, Privacy, Terms and Disclaimer put related links next to the article on wide screens.
* The shared sky carries the existing theme colours to the edges. Today, Daily and Astrology retain the candidate’s centre widths, spacing and structure. [Wider centre previews](ipad-screens/README.md) are for the layout teammate only.

## Verification

Reviewed [the screenshot pairs](ipad-screens/README.md) on iPad A16 and iPad Pro 13 in portrait and landscape, light and dark. The evidence includes 150 baseline frames, 152 final frames and 24 preview-only frames. The two additional final frames show the scrolled Settings footer on the Pro 13 in portrait.

Compared the native capture logs for 432 same-label controls and headings on Today, Daily and Astrology across the eight device, orientation and theme combinations. Their rounded positions and dimensions matched the baseline. Generated Daily phrases and moving decorations can differ.

The iPad routing, Profile, editing, service settings, help return, Ask and History suites passed 161 tests in 13 files. TypeScript, the mobile build, Capacitor copy, native asset comparison (768 files) and static iOS release source checks passed.

Simulator examples use local data with requests blocked. Check finger reach, keyboard behaviour and multitasking on a physical iPad before release. This pass did not test a live account, remote recovery or cloud sync.
