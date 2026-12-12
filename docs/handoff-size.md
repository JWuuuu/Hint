# Hint iOS app size

**The unsigned Release app fell from 270.66 MB to 125.39 MB.** The saving was 145,276,395 bytes, or 53.7%. Both builds target arm64 iPhone and iPad. The four selectable decks and all 62 back choices remain available.

## Integration

Local branch `job/size-1212` starts at `a0994223d50f0ef08858cb056c4747ca726d8c2b` on `candidate/hint-iphone-2026-12-11`.

| Commit | Contents |
| --- | --- |
| `f51dee7` | Mobile files, build filtering, asset URLs, regeneration script and tests |
| `754e798` | [Per-image inventory](size/images.csv) and ten full-size comparison pairs |
| Branch tip | This handoff |

The integrating chat owns the merge. No push, deployment or installation took place. The original public files, approved Classic remake, room controls, screen layouts, selection flow, receipt artwork and tracked Xcode project are unchanged.

## What shipped

The totals sum file lengths inside each uncompressed `App.app`. The first two rows are totals. The remaining rows break down the bundled interface. One MB is 1,000,000 bytes.

| Contents | Before bytes | After bytes |
| --- | ---: | ---: |
| **Complete App.app** | **270,662,900** | **125,386,505** |
| **App.app/public** | **267,242,457** | **121,966,070** |
| 62 card backs | 167,075,642 | 25,249,252 |
| Hint Classic, 78 fronts | 34,291,472 | 30,889,700 |
| Heritage, 78 fronts | 21,936,682 | 21,936,682 |
| Violet Dusk (sunset), 78 fronts | 15,067,706 | 15,067,706 |
| Ivory Gold, 78 fronts | 10,463,418 | 10,463,418 |
| Original prints, 78 fronts | 3,399,034 | 3,399,034 |
| Unused CardBacks.jpg and three legacy SVG backs | 48,307 | 0 |
| Other bundled files including compiled code | 14,960,196 | 14,960,278 |

The inventory covers 633 standalone image files before and 629 after. It includes each output path, dimensions, byte counts, SHA-256 and display slot or upper bound. Of those files, 489 stayed byte-identical, 140 were repacked and four were excluded. Xcode's separate `Assets.car` contains the app icon and Splash renditions. Those are included in the total. The embedded guide textures have variable animated sizes, so their rows give the canvas ceiling. System icons and files with no identified in-app slot have blank display sizes.

**Deck selection.** All four directories in the baseline picker were selectable. The build now copies only their 78 mapped files each. Extra decks, preview directories and unrelated files cannot slip in through the public directory copy. The separate preview script can still add its 78 approved remake JPEGs after the normal build. The standard build uses the existing Hint Classic set.

The legacy `cards/` prints are reachable through Daily, old readings without a deck ID and failed image loads. Removing them would change those experiences. A progressive trial saved 97,075 bytes but Apple ImageIO returned different pixels for all 78, so the build retains the original bytes. Lossless WebP trials on Heritage, Violet Dusk and Ivory Gold produced larger files for every one of the 234 cards. Their original WebPs remain intact.

## Pro Max sizing

These are layout bounds from the bundled CSS and component logic for a 440 × 956 point portrait viewport at 3×. The dimensions include the card frame. Borders and object fitting can make the image smaller.

| Use | Largest frame | Pixel budget at 3× | Shipped art |
| --- | --- | --- | --- |
| Single reveal, all backs | 132 × 218 pt with 1.035× lift | 410 × 677 | At least 411 × 678, aspect ratio preserved |
| Daily and guide handoff, Aquarius detailed | Up to 203 × 326 pt | 609 × 978 | 652 × 978 for cover |
| Expanded pick wheel | 124 × 198 pt at 1.035× | 386 × 615 | Covered by reveal sizing |
| Wash introduction | 132 × 208 pt | 396 × 624 | Covered by reveal sizing |
| Deck comparison | Up to 310 pt tall | 930 high | Uses the same fronts as the reader |
| Reader, maximum pinch | 212 × 340 pt at 1.5× | 954 × 1,530 | Original resolution for all fronts |

The reader uses object-contain. At full pinch, a 2:3 face fits within 954 × 1,431 px and a 768:1350 face within about 870 × 1,530 px before borders. Hint Classic is 768 × 1,152, Heritage and Violet Dusk are 768 × 1,350, Ivory Gold is 384 × 672 and legacy prints are 300 × 527. None was downscaled or upsampled before packaging.

The sizing comes from [the reveal](../artifacts/hint/src/modules/tarot/components/ReadingReveal.tsx), [the card frame](../artifacts/hint/src/modules/tarot/components/TarotCardVisual.tsx), [reader zoom](../artifacts/hint/src/modules/tarot/components/TarotHintReadingChat.tsx), [Daily](../artifacts/hint/src/modules/home/components/HomeDashboard.tsx) and [deck comparison](../artifacts/hint/src/modules/tarot/components/DeckComparison.tsx).

## Verification

* Built in mobile mode with Node 24.23.0 and pnpm 11.5.0. Ran `pnpm run mobile:build`, `pnpm exec cap sync ios` and `node scripts/check-native-assets.mjs` from `artifacts/hint` for each revision. All 767 baseline and 763 final generated files matched, plus two empty Capacitor placeholders per app. Checked both Xcode outputs against their respective iOS copies.
* Xcode 27.2 blocked normal Swift package resolution at `sandbox_apply: Operation not permitted`. For both measurements I used the same temporary project copy, linked the five locally compiled plugin modules and IONFilesystemLib 1.1.4 against cached Capacitor and Cordova 8.5.3 frameworks, and ran the App target through the Hint-Local-Store scheme in Release for generic iOS with signing off. Both builds succeeded. Verified arm64, device families 1 and 2, both embedded frameworks and all five plugin classes. Only dependency wiring changed in the temporary copy.
* **695 tests passed across 43 files** covering Tarot logic and components, public asset paths, receipt card pictures and Tarot receipt artwork. **Five native copy tests passed**, including missing and stale files. The new mobile tests check the picker, saved PNG IDs, dimensions, URL versions, all 452 reachable images, fallback mapping and a missing optimized file. App and Vite configuration typechecks passed. The test DOM logged missing canvas support, so those tests cannot verify rendered receipt pixels.
* Apple ImageIO and Core Graphics decoded both builds into sRGB. Compared pixel hashes of all 390 fronts at original dimensions and all 62 WebP backs against the corresponding Lanczos-resized PNG references. **Zero mismatches.** Also checked that the two halves of every proof match pixel for pixel. This checks the encoding after sizing. Actual iOS resampling, masking and animation still need a device check.

**Still unverified.** CoreSimulatorService refused the connection. No live phone or tablet interactions were tested. Confirm first flip, zoomed details, Daily handoff, restored readings and seven- and nine-card receipts on iPhone and iPad. The exact standard SwiftPM archive, signed download, App Store thinning and installed storage remain unmeasured.

## Maintaining the files

Normal builds use the checked-in [mobile art](../artifacts/hint/mobile-tarot/). When source art changes, run `node scripts/encode-mobile-tarot.mjs` from `artifacts/hint` with FFmpeg, cwebp and jpegtran on PATH. This run used FFmpeg 9.0.2, libwebp 1.6.0 and libjpeg-turbo 3.2.0. Recheck the output and update the affected version strings. The existing PNG filenames remain the stored identifiers. Only the mobile URL changes to `.webp?v=20261212-webp`. Hint Classic keeps its JPEG filenames with `?v=20261212-progressive`.

## Five backs at full size

**Left is before. Right is after.** Each left side uses the original PNG resized once to the listed display resolution. Each right side is the decoded shipping WebP at 1:1. Open a pair to inspect full pixels. The original links preserve the full input resolution.

### Aquarius waterbearer, used by Daily

[Original 1,024 × 1,536](../artifacts/hint/public/brand/tarot/card-backs/07_Zodiac_Set_A_Detailed/11_Aquarius_Waterbearer_Teal_Gold.png) · [Full pair, 652 × 978 per side](size/back-aquarius.png)

![Aquarius before and after](size/back-aquarius.png)

### Celestial Sky

[Original 785 × 1,374](../artifacts/hint/public/brand/tarot/card-backs/00_Hint_Sky_Deck/01_Sky_Deck_Celestial_Navy_Gold.png) · [Full pair, 411 × 720 per side](size/back-sky.png)

![Celestial Sky before and after](size/back-sky.png)

### Moon Tide

[Original 780 × 1,607](../artifacts/hint/public/brand/tarot/card-backs/01_Final_Eight_Set/02_Moon_Tide_Lavender_Gold.png) · [Full pair, 411 × 847 per side](size/back-moon.png)

![Moon Tide before and after](size/back-moon.png)

### Dawn Gate

[Original 868 × 1,627](../artifacts/hint/public/brand/tarot/card-backs/01_Final_Eight_Set/05_Dawn_Gate_Ivory_Gold.png) · [Full pair, 411 × 771 per side](size/back-dawn.png)

![Dawn Gate before and after](size/back-dawn.png)

### Sagittarius pink archer

[Original 1,024 × 1,536](../artifacts/hint/public/brand/tarot/card-backs/08_Zodiac_Set_B_Minimal/09_Sagittarius_Pink_Archer_Minimal.png) · [Full pair, 452 × 678 per side](size/back-sagittarius.png)

![Sagittarius before and after](size/back-sagittarius.png)

## Five current Hint Classic fronts at full size

Both sides are native 768 × 1,152 pixels. The left JPEG comes from the starting build and the right JPEG from the optimized build. These examples use the current deck only.

### [The Lovers](size/front-lovers.png)

![The Lovers before and after](size/front-lovers.png)

### [The Sun](size/front-sun.png)

![The Sun before and after](size/front-sun.png)

### [Seven of Cups](size/front-cups-seven.png)

![Seven of Cups before and after](size/front-cups-seven.png)

### [Ace of Wands](size/front-wands-ace.png)

![Ace of Wands before and after](size/front-wands-ace.png)

### [King of Swords](size/front-swords-king.png)

![King of Swords before and after](size/front-swords-king.png)
