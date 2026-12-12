# b3 accessibility handoff

December 12, 2026

## Local commits

Branch `job/b3-accessibility-1212` starts at `322dd3656e8d9542f0a446554bd24bece9c724f5` on `candidate/hint-iphone-2026-12-11`.

1. `b7b0465ed9473033626767906b99bd5ee3d8807f` contains the app changes and tests.
2. `Record b3 accessibility checks and device follow-up` adds this handoff only.

The Scan App Features chat owns integration. No merge, push, deployment or installed app change occurred.

## What changed

- Added and tested spoken names in English, Simplified Chinese, Spanish, Japanese and Korean across opening, tester code entry, Today, Daily, Tarot, Ask, History, Profile and receipt sharing. Decorative layers stay silent. The mascot has a single short name or its action name when interactive.
- Matched reading order to the visible controls on Today and History. Daily dates have full spoken names. Closed cards keep their identity private until reveal. Tarot announces the draw state, card position and orientation, with distinct names for selectable backs.
- Enabled assistive activation through the same two steps used by touch to lift and confirm a card. A pointer click following touch cannot count twice. The Tarot voice prompt isolates its controls and returns focus on close. Ask separates text entry, dictation and live conversation.
- The native iOS shell measures the system body font at launch, on size changes and on return to the app. Above the standard 17 pt size, prose follows the body scale. Headings, controls and dock labels grow more gradually to fit around fixed art. Long content can wrap or scroll, including the card preview and receipt reading view.
- Applied the motion preference before paint, removed animation delays in reduced mode and suppressed extra movement in onboarding, voice feedback, chat and Tarot. The default palette, spacing, protected center layouts, Tarot geometry and receipt art are unchanged. Collection and Personalities remain closed.

## Checks run

| Check | Result |
| --- | --- |
| Main flow and regression tests | 1,042 passed across 98 files |
| Final focused rerun after reading order and large text edits | 143 passed across 4 files, included in the broader set |
| `pnpm run typecheck:libs` and `pnpm run typecheck:web` | Both passed |
| `pnpm run mobile:build` | Passed with temporary fixture values |
| Built bundle inspection | Found the iOS font probe, scale variable and large text rules for Daily and Tarot |
| `git diff --cached --check` | Passed for the app commit |

The tests cover invalid tester codes, hidden card identities, voice controls, focus return, drawing without a pointer, reduced motion and a simulated system font change from 17 to 53 and back to 17. The component environment mocks native speech, screen measurements and other device services. It cannot measure real VoiceOver output or rendered line breaks.

Commands run from the worktree root with Node 24 and pnpm 11

```sh
pnpm --filter @workspace/hint exec vitest run --maxWorkers=2 --testTimeout=20000 --reporter=dot src/App.firstRun.test.tsx src/AppShell.navigation.test.tsx src/components/app src/components/voice src/components/mascot src/modules/home src/modules/ask src/modules/features/DailyPullView src/modules/readings src/modules/receipt-printer src/modules/tarot/components src/modules/me src/lib/mobile src/lib/motionPolicy src/lib/i18n src/App.accessibility.test.tsx src/modules/tarot/logic/cardBackLabels.test.ts
pnpm --filter @workspace/hint exec vitest run --maxWorkers=2 --testTimeout=20000 --reporter=dot src/App.accessibility.test.tsx src/modules/home/components/HomeDashboard src/modules/tarot/components/TarotRoomFlow.component.test.tsx
pnpm run typecheck:libs
pnpm run typecheck:web
VITE_API_BASE_URL=https://api.mydailyhint.com VITE_HINT_PUBLIC_URL=https://mydailyhint.com VITE_HINT_DOWNLOAD_URL=https://mydailyhint.com/download HINT_APPLE_TEAM_ID=ABCDE12345 HINT_ASSOCIATED_DOMAIN=mydailyhint.com pnpm run mobile:build
```

This checkout had no mobile environment file. The build used the public URL and team ID fixtures from `artifacts/hint/scripts/check-iphone-candidate.test.mjs` for that command only. The bundler reported annotation, source map and chunk size warnings. No signing, provisioning or app installation was tested.

## Still needs an iPhone and iPad

No Xcode, Simulator, browser or computer control was used. The largest size still needs a visual check before sign-off.

1. Swipe through each flow with VoiceOver in all five languages. Check one mascot announcement, silent stars, reading order, invalid tester code feedback, the full Daily date and the return of focus after closing dialogs.
2. Use VoiceOver to lift then confirm a Tarot card. Check that one activation cannot commit a draw, hidden faces stay unnamed and revealed positions, names and orientations sound correct. Repeat with touch.
3. On a compact iPhone, a large iPhone and iPad in both orientations and Split View, set Larger Accessibility Sizes to the maximum. Check wrapping, overlap and access to every action with the keyboard open. Include long Spanish labels, CJK text, dates, card previews, long readings, Profile and the receipt footer. Change the size while Hint is running and after returning from Settings.
4. Try Ask by text, dictation and voice with microphone permission granted and denied. Listen for repeated announcements and check pause, end, cancel and send. Test receipt Skip, reading view, save, the native share sheet and cancellation.
5. Toggle Reduce Motion in iOS and in Hint separately, including during a session. Check opening, Today, Daily, Tarot draw and reveal, voice feedback, chat and receipt printing. Verify that reduced motion leaves no waiting state or blocked action.
