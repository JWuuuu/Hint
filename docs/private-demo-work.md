# Hint private demo work

The demo should take a new tester from invitation to a saved, shareable reading, then bring that tester back to the same letter after a restart. The working baseline is `fe5c5d5`. Use the combined checkout for verification. Each owner has a separate working copy.

| Work | Owner | Completion check |
| --- | --- | --- |
| Core repairs | Existing repair chat | Restore opened letters offline, retry a failed voice turn once, and preserve the paused answer. |
| Daily and access | Daily and sign-in | A sealed card points to Today after a successful fetch. An expired or revoked credential gives a useful recovery instruction and preserves the original owner. |
| Reading accuracy | Tarot and History | A fallback remains identifiable in the conversation, History, copied text, playback and receipt. A completed reading carries no fallback notice. |
| Question handoff | Ask and onboarding | Transfer the selected question for editing without including it in the URL, sending it automatically or replacing another reading. Skip and service consent still work. |
| Small screens | Mobile layout | Check the date strip and check-in calendar at 320, 375 and 440 px, then check larger type in both appearances. |
| Installation and service | Release checks | Verify the exact commit, mobile configuration and isolated enrollment path. Check actual host readiness, database continuity, invite capacity and review access before inviting anyone. |
| Return visits | Today and Daily proposal | Agree on local versus UTC reset and how to label symbolic scores. An optional reminder needs an explicit user opt-in and a way to cancel. Keep the existing reset until the client and server can change together. |
| Card fronts | Classic artwork | Follow the independent artwork goal below. Keep both the existing decks and the separate purple artwork available. |
| Verification | Integration | Rerun the original failing cases, full frontend suite, typecheck and mobile build on the combined commit. Record browser, real device and live service evidence separately. |

## Classic artwork goal

Deliver 78 unique, sharp fronts in the illustrated style of the existing Hint Classic Fool. The traditional reference for each card determines the scene. The Classic reference supplies the rendering style. Check the Fool, Seven of Cups and a court card internally before proceeding. No per-card owner approval is needed.

1. Match each original filename. Keep figures, positions, gestures, object counts, animals, background symbols, inscriptions and orientation. Check small details at full size.
2. Use only the titles and numerals found on that original. Keep treatment compact and readable at spread size. Reject duplicate text, an oversized title panel, obscured details or an added wordmark.
3. Track generated, reviewed, accepted and rejected cards separately. On resume, skip verified work. Correct only failed cards and inspect those versions again. Preserve a record of any unavoidable deviations.
4. Deliver a contact sheet, a per-card review log and 78 final images. Check 22 Major Arcana and four suits of 14. A file count alone cannot confirm visual fidelity.

The art job writes to the separate `tmp/classic-remake` directory in the original Hint app checkout. Keep it outside the app bundle until the set is reviewed. The existing `tmp/new-deck` is a different art direction.

## Remaining evidence

Follow the [iPhone checklist](iphone-candidate.md) for device and service checks. Capture the commit, screen size, theme and observed result for each issue. Verify the reported keyboard lag, magnifier, first card stutter, badge overlap, mascot placement and heat on a phone. Measure package size and first-card latency before deciding whether to re-encode any card backs. Keep Astrology and the Today and Daily center layouts with their existing owners.
