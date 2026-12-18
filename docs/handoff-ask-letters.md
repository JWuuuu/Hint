# Ask letters · December 18, 2026

Branch `job/ask-letters-1218` starts at `fabedaf510458d5e53c7443e03929f7b969d949d`. Commit `3396eee2` contains the app changes and tests. Revert that commit to restore the previous room.

## Changes

1. The sky shows through the invitation. Both room labels and the glass panel are gone.
2. The heading uses Today’s serif styling, with “mind?” in italic accent ink. The helper sentence is unchanged.
3. Hint has an 80 pt slot beside the heading. The controls sit outside the scrolling thread.
4. Three italic starters have hairline separators and at least 56 pt of height. Each fills and focuses the draft.
5. The reader’s note sits at the right without a label or bubble.
6. Replies sit at the left. Playback and Tarot have labeled 44 pt buttons below the answer. The Tarot action carries the paired question ID. A saved question with no answer retains its own action. Crisis questions have no Tarot action.
7. The top-right history button opens a modal bottom sheet. It holds past conversations, New conversation and the saved confirmation. Save failures remain beside the draft.
8. The writing bar uses a hairline and “Write to Hint…”. No standalone Daily star seal was available, so Send uses the existing icon. The voice shortcut stays visible and retains its empty-draft requirement. Recording replaces the row until confirmed or canceled. The visible layout subtracts the keyboard inset once.

Only Ask opts into the shared chat variants. All new copy is present in English, Simplified Chinese, Spanish, Japanese and Korean. Ask continues to use the app’s existing constellation text and control clearance.

## Verification

* Workspace type checks passed with Node 24.23.0 and pnpm 11.5.0.
* The mobile bundle built with isolated local test URLs. Capacitor copied it to the iOS target. The native asset check matched all 777 files.
* The default shared chat markup matched before and after for a question, reply, empty voice composer and populated composer. The combined SHA-256 was `b0e4db1c8e42b6d342ecee1e59e1cd220e2b2f3bfebd85951c185da430fc0096`. This checks markup only.
* The Ask tests cover starter focus, five languages, the sheet, playback, question pairing, draft restoration, dictation, crisis replies, retry and rate limits. Theme checks inspect declared button sizes. The nine Ask-to-Tarot integration cases passed after restoring the unanswered-question action.
* Final app run with `vitest run --maxWorkers=3` passed all 2,606 tests across 219 files. A previous four-worker run missed the mascot slot in the Tarot room picker test. It passed on the full rerun with no code changes.

## Blocked native checks

CoreSimulator refused device enumeration before editing and again after the build (POSIX 61). Xcode could not resolve Swift packages because the sandbox denied manifest compilation after redirecting the cache into the worktree. No installed app was updated.

No screenshots were captured. The outstanding matrix for `docs/ask-letters/` is before and after on iPhone 17 Pro Max and iPhone SE, both themes, for the invitation, one question with a long reply, history sheet, open keyboard, recording bar and error. The Tarot reading chat screenshot pair is also outstanding. Native verification of largest text, star clearance, hit areas and keyboard or mascot overlap remains open.
