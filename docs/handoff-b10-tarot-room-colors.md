# B10 · Tarot room colors

Ready for review on `job/b10-tarot-room-colors-1212`. The branch starts at `05dcee1`, the tip of `candidate/hint-iphone-2026-12-11` when the worktree was created. No merge, push or deployment.

| Commit | Contents |
| --- | --- |
| `d3d584d` | Extend the review colors through choice, reveal and reading. Add contrast and flow tests. |
| `5e0fc22` | Add the [iPhone and iPad comparison index](b10/README.md) and 352 full-resolution captures. |

The final commit adds this handoff. Before editing, I archived `artifacts/hint/src` from `05dcee1` in this worktree at `.cache/b10/before.tar.gz`. The local backup has SHA-256 `f38cb206fa89e58fb9b6d89a75f5080013b070bf698689e4914e331764acba2f`. The same source is in the base commit.

## What changed

Each of the 11 room designs has one light and one dark definition in `reading-reveal.css`. The review gradients from `17a4932` supply the soft accent and gradient endpoint. Each room sets its accent and foreground. The track, border, panels and secondary labels derive from these values. The reading menu carries the room ID when rendered outside the screen hierarchy.

The selected colors follow the pick tray, progress line, chips, icons, Reveal, Next, Read my Hint, reading panels, retry, save, share, message controls and card details. Source changes stay in `artifacts/hint/src/modules/tarot/components/`. No changes to the original room backgrounds, card art, available rooms, arc, spread logic, selection flow, cut or shuffle.

## Simulator comparisons

[Browse all 176 before/after pairs](b10/README.md). Each device has 11 rooms × 2 themes × 4 steps × 2 versions. All 352 links, file dimensions and unique image hashes were checked.

| Example | Before | After |
| --- | --- | --- |
| Star Field · light · card choice · iPhone | [Before](b10/iphone/before/stars-light-choice.jpg) | [After](b10/iphone/after/stars-light-choice.jpg) |
| Deep Sea · dark · three chosen · iPhone | [Before](b10/iphone/before/sea-dark-three.jpg) | [After](b10/iphone/after/sea-dark-three.jpg) |
| Soft Dawn · light · reveal · iPad | [Before](b10/ipad/before/dawn-light-reveal.jpg) | [After](b10/ipad/after/dawn-light-reveal.jpg) |
| Wisteria · dark · reading · iPad | [Before](b10/ipad/before/wisteria-dark-reading.jpg) | [After](b10/ipad/after/wisteria-dark-reading.jpg) |
| Lotus Pond · light · reading · iPhone | [Before](b10/iphone/before/lotus-light-reading.jpg) | [After](b10/iphone/after/lotus-light-reading.jpg) |

Xcode ran a separate Simulator-only target on iPhone 18 Pro (1206 × 2622 pixels) and iPad mini A20 Pro (1512 × 2316 pixels). The capture build mounted the app shell and Tarot room with fixed cards and a saved sample answer. Each image shows the native app window without system chrome. Reveal shows all three cards open. The earlier steps for saved-only rooms and access to Night Garden were seeded for comparison. The capture harness is local only.

## Verification

| Check | Result |
| --- | --- |
| `pnpm --filter @workspace/hint run test:tarot` | 733 passed in 43 files. Includes all 22 palettes, 101 samples per button gradient, Reveal through Read my Hint, saved rooms and a failed request with retry. |
| `pnpm --filter @workspace/hint exec vitest run src/modules/ask/AskHint.voice.test.tsx` | 4 passed. Shared voice controls retain their existing Ask behavior. |
| `pnpm run typecheck:libs` and `pnpm --filter @workspace/hint run typecheck` | Passed. |
| `pnpm run mobile:build`, `pnpm exec cap copy ios`, `node scripts/check-native-assets.mjs` and `pnpm run check:ios:source` | Passed. All 763 bundled files matched the iOS copy. The last three commands ran in `artifacts/hint`. |
| Simulator checks on 176 updated screens | Room, theme and step matched. The smallest measured button, link or text area was 44 × 44 pt. |
| Contrast | Lowest checked accent text against room stops was 4.85:1. Primary labels reached at least 5.92:1, chips and small controls 6.02:1, reading text on panels 10.01:1 and progress fill against track 5.04:1. |
| `git diff --check` | Passed. |

The build reported a large JavaScript chunk. The component tests reported missing canvas support in jsdom. Both completed successfully. Visual comparisons used the native Simulator build.

## Limits and approval

* The measurements cover control boxes. In the existing fan, neighboring cards can cover part of each other. A separate 44 pt exposed area per card is unverified. Changing overlap or hit testing would require approval to change the arc.
* The Tarot share button follows the room. The shared receipt sheet, printer, receipt artwork, system share UI, outer iPad margins and shared palette stay unchanged. Any app-wide styling needs separate approval. Home, Today, Daily, Ask, History and Profile have no source changes.
* Physical devices, live readings, purchases, the system share flow and a continuous manual run through every room were not tested. Retry and intermediate interactions have component coverage. The screenshots use fixed English states and do not establish every animation frame or transient overlay.
