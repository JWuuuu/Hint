# History opens with the latest saved letter

Local branch `job/b4-history-1212` starts at `322dd3656e8d9542f0a446554bd24bece9c724f5` on `candidate/hint-iphone-2026-12-11`. The Scan App Features chat owns the merge.

| Commit | Change |
| --- | --- |
| `29e942f78938a900c623ee2f03b49d2daedc762a` | History, Profile and receipt wording, letter ordering and tests |
| Branch tip, `Document History verification and remaining device checks` | This handoff |

## What changed

History opens on All. The first item is a link to the latest Daily or Tarot letter with its date and a one-line preview. The detail keeps the full text. Totals and filters follow the preview, and zero values disappear. Questions and Ask conversations remain accessible separately. They do not count as saved letters.

Daily stores a calendar date at noon. To compare the newest local Daily card against Tarot, History reads the opening time from the matching profile, day and card receipt. Without a matching receipt, it uses the stored timestamp. Older Daily letters retain their existing calendar timestamps. Local and server copies with the same ID count once, with the local words shown in both preview and detail.

A successful empty result says “No saved letters yet. Today's will be your first.” A pending, failed or offline lookup does not claim that History is empty. English, Simplified Chinese, Spanish, Japanese and Korean use the same term for saved letters across History, Profile and the receipt dialog. The share sheet calls the shared item a letter. Saving a receipt image to Photos remains a separate action.

Today, Daily, Astrology, Tarot selection, receipt art and room availability are unchanged. No merge, push, deployment or installation.

## Local verification

Node 24.23.0 and pnpm 11.5.0. The focused unit run passed **449 tests in 35 files**. It covers zero, one and many letters, same-day ordering in both directions, duplicate IDs, question-only history, opening detail, recovery, localized labels, receipt printing and mocked native sharing.

From the worktree root, with the mobile settings from the project’s deployment configuration and iOS target, these checks passed.

```sh
pnpm --filter @workspace/hint exec vitest run --maxWorkers=3 src/modules/readings src/modules/me src/modules/receipt-printer src/lib/i18n.test.ts src/lib/clearHistory.test.ts src/lib/dailyTarotReceipts.test.ts src/modules/tarot/logic/shareReceipt.test.ts
pnpm exec tsc --build lib/api-client-react
pnpm --filter @workspace/hint run typecheck
pnpm run mobile:build
cd artifacts/hint
pnpm exec cap copy ios
node scripts/check-native-assets.mjs
```

All 762 files in the mobile output matched the iOS copy. The build reported nonblocking Zod annotation, dropdown source map and large JavaScript chunk warnings. The bundled styles include single-line truncation and the narrow-screen counter layout. No browser or Xcode app was opened.

## Needs an iPhone and iPad screen

1. Check the empty message, a single letter and mixed letters in both themes. Confirm the latest card comes before all counts, long summaries end in an ellipsis, and text remains readable at large sizes in all five languages.
2. Open Daily and Tarot in each order on the same day. Tap the preview, check the full letter, go back and switch filters. Verify the order after relaunch and with the phone offline.
3. Check the Profile link, receipt header and native share sheet. Confirm the translated text fits, the paper art is unchanged and saving to Photos remains distinct from saving a letter.

No native binary was built or run. Physical taps, layout, VoiceOver, printing and the system share sheet remain unverified on device.
