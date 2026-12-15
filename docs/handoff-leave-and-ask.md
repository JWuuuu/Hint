# Leaving Tarot and bringing a question from Ask

December 15, 2026 · `job/leave-and-ask-1215` · based on the arrival merge `e97bbd58`

Home opens directly once History has the completed answer, including a saved local reading. The first History write reserves an ID while the answer is pending. That write alone does not clear the warning. A failed save, a draft or a reply in progress still needs protection.

A saved Ask conversation can send a question directly to Tarot. The question stays editable and nothing is sent automatically. An open Tarot session can give way to a new question only if it is empty or has a matching completed History entry for this reader. A pending or unrelated draw stays protected.

Automatic scrolling stops with at least 12 points above the latest question inside the thread. The saved status has its own 8-point bottom padding. A long reply may require a scroll to finish reading. Manual scrolling and Reduce Motion remain available.

## Simulator checks

The isolated iOS app used local fixtures for a saved Ask conversation, a three-card answer and Today. The same inputs ran before and after on each device. The larger screen used a longer Ask answer. The capture started at the reading step, verified the saved History status was `ready`, then activated Home. A separate unfinished question exercised the warning. No physical phone or live service was used.

The question text started 22.5 points above the SE thread edge and 15.5 points below the Pro Max edge before the fix. In the latter case the top of the bubble and the speaker label were clipped. After the fix the text started 49.5 points below the thread edge on both sizes and in both themes.

| Screen | SE light | SE dark | 18 Pro Max light | 18 Pro Max dark |
| --- | --- | --- | --- | --- |
| Ask after the reply | [Before](leave-and-ask/se-light-thread-before.jpg) · [After](leave-and-ask/se-light-thread-after.jpg) | [Before](leave-and-ask/se-dark-thread-before.jpg) · [After](leave-and-ask/se-dark-thread-after.jpg) | [Before](leave-and-ask/max-light-thread-before.jpg) · [After](leave-and-ask/max-light-thread-after.jpg) | [Before](leave-and-ask/max-dark-thread-before.jpg) · [After](leave-and-ask/max-dark-thread-after.jpg) |
| Use this question in Tarot | [Before](leave-and-ask/se-light-handoff-before.jpg) · [After](leave-and-ask/se-light-handoff-after.jpg) | [Before](leave-and-ask/se-dark-handoff-before.jpg) · [After](leave-and-ask/se-dark-handoff-after.jpg) | [Before](leave-and-ask/max-light-handoff-before.jpg) · [After](leave-and-ask/max-light-handoff-after.jpg) | [Before](leave-and-ask/max-dark-handoff-before.jpg) · [After](leave-and-ask/max-dark-handoff-after.jpg) |
| Completed reading before Home | [Before](leave-and-ask/se-light-saved-before.jpg) · [After](leave-and-ask/se-light-saved-after.jpg) | [Before](leave-and-ask/se-dark-saved-before.jpg) · [After](leave-and-ask/se-dark-saved-after.jpg) | [Before](leave-and-ask/max-light-saved-before.jpg) · [After](leave-and-ask/max-light-saved-after.jpg) | [Before](leave-and-ask/max-dark-saved-before.jpg) · [After](leave-and-ask/max-dark-saved-after.jpg) |
| Home from saved reading | [Before](leave-and-ask/se-light-home-before.jpg) · [After](leave-and-ask/se-light-home-after.jpg) | [Before](leave-and-ask/se-dark-home-before.jpg) · [After](leave-and-ask/se-dark-home-after.jpg) | [Before](leave-and-ask/max-light-home-before.jpg) · [After](leave-and-ask/max-light-home-after.jpg) | [Before](leave-and-ask/max-dark-home-before.jpg) · [After](leave-and-ask/max-dark-home-after.jpg) |
| Home from unfinished question | [Before](leave-and-ask/se-light-warning-before.jpg) · [After](leave-and-ask/se-light-warning-after.jpg) | [Before](leave-and-ask/se-dark-warning-before.jpg) · [After](leave-and-ask/se-dark-warning-after.jpg) | [Before](leave-and-ask/max-light-warning-before.jpg) · [After](leave-and-ask/max-light-warning-after.jpg) | [Before](leave-and-ask/max-dark-warning-before.jpg) · [After](leave-and-ask/max-dark-warning-after.jpg) |

## Verification

The two focused test files passed 112 tests. Coverage includes the pending History record, saved answer, failed save and retry, draft cancellation, direct handoff, protection of an earlier draw, and long replies with both motion settings.

The full app suite passed 2,593 tests in 218 files. Shared libraries built, the app and API type checks passed, and the mobile build matched all 776 files copied to iOS. The static iOS release check passed.

Changes are confined to Ask, Tarot exit and session handling, tests and this evidence. The Daily seal work remains separate. The Today, Daily and Astrology centres, Tarot selection and spread, and receipt artwork are unchanged.
