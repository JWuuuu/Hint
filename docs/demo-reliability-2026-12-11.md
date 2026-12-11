# Demo reliability handoff · 2026-12-11

Base: `624e99ad149f245d187ef245c0349c41125acc79`, the latest local `feat/demo-9-2026-12-11` revision at handoff.

Working branch: `fix/demo-reliability-2026-12-11`.
Working checkout: `hint-continuation`.

The original `/Users/jwu/Projects/Hint-mascot` checkout was read only in this session. These commits are in the working checkout above. They have not been merged into the original checkout, pushed, deployed, or installed on an iPhone.

## Completed changes

| Commit | Result |
| --- | --- |
| `35ecf63` | New phones see the tester-code page immediately. Missing codes never call enrollment. Slow service no longer silently opens the app after 2.5 seconds. Existing credentials are retained. Rate limits are distinguished from connection failures. |
| `ab8719e` | Opening Daily no longer reveals a card. Today can show an already opened, saved letter after an offline relaunch. A fresh offline reader gets Retry. Display caches cannot authorize new reveals or award check-in credits. New state copy is available in all five languages. |
| `4defcb3` | General card meanings are labeled when a personal reading fails. Retry is beside the answer and retains the question and cards. Printed and shared receipts retain the fallback notice. Failed voice questions can be resent without re-recording or duplicating a Tarot turn; Use text returns to the retained draft or conversation. Voice no longer promises that every message was saved. |
| `dda17b2` | Tarot uses night surfaces and readable text through its steps while keeping the selected room palette. Its entry identifies the Tarot Room, and Home uses the shared treatment. Check-in actions and calendar controls have at least 44 px target dimensions, with darker weekday text. |

## Verification

- Full frontend unit and component suite: **177 files, 1,734 tests passed** on the final code.
- Frontend TypeScript check: passed.
- Launch-intro source check: passed.
- Production Vite build: passed. Existing large-chunk warnings remain.
- `git diff --check`: passed before committing.
- Regression coverage includes ten fresh fictional phones making ten enrollment requests, restored native credentials, missing/invalid/rate-limited codes, Daily not opening the card, offline display isolation from rewards, fresh-offline Retry, fallback notices on receipt artwork, and voice resend/double-click recovery.

The ten-phone result counts client requests against a mocked endpoint. It does not establish production same-Wi-Fi capacity; invitation caps and deployed server limits still need a real service check. No server rate limits were loosened.

Browser checks were attempted with the existing Today reconnect and Tarot navigation suites. The local test server could not start: `listen EPERM: operation not permitted 127.0.0.1:5180`. Consequently, this pass contains **no new browser screenshots, visual approval, or physical-iPhone evidence**. The dark theme and target geometry need visual checks on both small and large screens before release.

## Still open

1. Integrate these commits into the active development checkout after comparing its latest head; the original was still `624e99a` when last checked.
2. Run the existing browser flow checks and inspect both appearances, larger text, room navigation, the check-in calendar, fallback receipts, and voice recovery.
3. Install the signed build and run the phone checklist, including typing lag, long press/magnifier, first-card stutter, mascot heat and placement, native speech, sharing and permissions.
4. Verify an awake backend, invitation capacity, database continuity and reviewer access. No paid plan or hosting settings were changed.
5. Decide daily reset semantics with the page owner. UTC behavior remains unchanged. Daily score provenance, period summaries and center-layout proposals remain open.
6. Ask-to-Tarot question handoff, unused onboarding focus, daily reminder, and the remaining roadmap items are not part of these commits.
7. The existing 78-card deck remains at `/Users/jwu/Projects/Hint/artifacts/hint/tmp/new-deck/`. It was not regenerated, changed, or connected to Hint Card 2 in this pass. Its fine-detail review and the second art style remain separate work.

The previous six speech/mascot fixes and the latest Profile constellation work are preserved in the base revision. No new readiness score is assigned without device evidence.
