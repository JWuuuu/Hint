# Hint iPhone candidate, December 11

Use branch `candidate/hint-iphone-2026-12-11` in the hint-recovery checkout. The readiness review describes the earlier demo. Commit `4f9135a` preserves that baseline. All 14 local checkout tips are ancestors. All 37 tracked changes in the original Hint checkout match this candidate byte for byte. The unused sharing prototype, separate deck artwork and generated build folders stay outside this change.

## Changes and verification

| Issue | Expected result | Local check |
| --- | --- | --- |
| Saved note after UTC midnight | Read, edit and clear an existing note. An unopened card stays sealed and its details stay off the wire. | Service and route tests with simulated storage, plus the Daily screen |
| Profile saved only on device | Show synced only when the response confirms the submitted details. Late replies cannot replace a newer edit or deletion. | Profile hook with valid, malformed, offline and delayed responses |
| Today and Daily disagree | Use noon UTC for each calendar date and count calendar days independently of daylight saving. | The original Chicago fixture went from 109 different scores to zero in 365 dates. Category scores also agree in Chicago and Taipei. |
| Period summaries omit streaks | Keep streak rewards separate from scores. A later check-in cannot rewrite a previous score. | Day and summary inputs agree with and without a streak. |
| Dreams appears live | The preview setting governs both visibility and the badge, including search. | English and Chinese Rooms tests |
| Animal Tarot saves with nowhere to open them | Hide Save and Open together while Collection is closed. Existing data stays intact. | Closed and enabled configurations |

Node 24 checks passed for the client, server and shared types. The app suite passed 1,875 tests, the focused server suite passed 161 tests across 14 files, and 21 release script tests passed.

## Before distributing

1. Run the daily Tarot integration tests against an isolated PostgreSQL database. Verify the saved note remains accessible after a UTC rollover, clearing history removes it and another owner cannot read it.
2. Release the compatible API before the mobile update. The previous server still rejects notes from expired cards.
3. Follow the [iPhone verification steps](iphone-candidate.md) on a signed device. Include fresh sign-in, offline restart, profile recovery, the midnight transition and collection visibility. Verify rendering on device because the app test environment lacks canvas rendering.

This is a local engineering candidate. The remaining release and business findings in the [readiness review](hint-readiness-2026-12-11.md) still require separate evidence.
