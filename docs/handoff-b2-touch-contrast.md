# B2 touch targets and text contrast

Local branch `job/b2-touch-contrast-1212` is ready for review by Scan App Features. No merge, push, deploy or installation was performed.

## Commits

| Revision | Contents |
| --- | --- |
| `322dd3656e8d9542f0a446554bd24bece9c724f5` | Starting tip of `candidate/hint-iphone-2026-12-11` |
| `f4ad68ce04538b5c41c771846ff4b6aae39647bd` | Scoped hit areas, text colors and regression tests |
| Branch tip, “Document touch and contrast checks for the iOS handoff” | This handoff only |

## What changed

The app reserves at least 44 × 44 CSS pixels for controls in the requested screens and their menus. This assumes the existing device-width viewport at scale 1. The checkbox label provides its tap area. The card wheel keeps its existing geometry.

| Screen | Changes |
| --- | --- |
| Today tiles and check-in | Stronger tile descriptions, score suffix, status, reveal button and calendar text. The seven-column grid stays in place. |
| Ask and Tarot | Clearer prompts, placeholders, loading and error text, menu and voice controls, room labels, tray and detailed readings. |
| History | More contrast for saved entries, dates, filter counts and links, including the tint over the active filter. |
| Profile and Settings | Separate space for the gear beside the mascot, stronger form and action text, and full-height language options at tablet widths. |

The central Today, Daily and Astrology layouts, Tarot arc, spread and selection flow, and receipt art are unchanged. Collection and Personalities remain closed.

## Verification

Using Node 24 and pnpm 11.5.0 from the worktree root, the following checks passed.

```sh
node_modules/.bin/tsc --build lib/api-client-react
pnpm --filter @workspace/hint run typecheck
pnpm --filter @workspace/hint exec vitest run --maxWorkers=2 \
  src/modules/home/components src/modules/me src/modules/readings src/modules/ask \
  src/modules/tarot/components src/modules/tarot/logic/pickWheelGeometry \
  src/components/app/ProfileForm src/components/app/RoomVisitBoundary src/components/app/controls.test
pnpm --filter @workspace/hint run mobile:build
git diff --cached --check
```

All 579 tests in 46 files passed, including the 14 new cases in `artifacts/hint/src/components/app/controls.test.tsx`. The mobile build used the five public configuration values from `artifacts/hint/scripts/check-live-release.test.mjs`. The bundled CSS contains both sets of text tokens, the 44 px minimums, Ask overrides, History count tint and Tarot tray rule. Rollup warned about removable annotations and large chunks. Some existing tests logged missing canvas support in jsdom.

The new checks open the check-in calendar and Settings language menu, inspect declared target bounds for those controls and representative fixtures, and check the wheel size constants. They use relative luminance with 4.5:1 for small text and 3:1 for the large score. Coverage includes both themes, selected calendar tint, sampled action gradients, History count tint, representative sky and glass colors, and the background stops for all 11 Tarot rooms.

## Still needs a screen

No Xcode, Simulator, physical device, browser or computer control was used. The mobile build produced the bundled interface only. Unit tests cannot verify actual WebKit hit regions, overlap after transforms, clipping or the contrast of every rendered pixel over animated backgrounds.

Check both themes on a small iPhone, a Pro Max and an iPad, including narrow Split View. Repeat with larger text and inspect long translations across the five app languages.

1. Measure the effective 44 × 44 pt areas and tap adjacent edges of Today tiles, calendar controls and dates. Check selected, completed and future days and the first and last columns.
2. In Ask and Tarot, open the keyboard, voice controls, retry states and menus. Check locked labels, tray slots and detailed readings against changing highlights. Verify card taps still select the intended card.
3. Scroll History filters to both ends and check arrow taps, counts and saved links. Tap the Profile gear and mascot separately, then check Settings switches, forms, confirmation actions and all five language choices.
4. Sample the brightest and darkest backgrounds behind text, including pressed, disabled and loading states. Confirm 4.5:1 for small text and 3:1 for large text.
