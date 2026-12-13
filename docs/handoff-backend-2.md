# Backend round 2

**HOLD for Scan App Features until Jack's Mac reports PASS.** The local branch is `job/backend-2-1212` in `hint-backend-2`. It started at `ab56c06a40d86c8a1040c7dd405b8219c89320d1` on `candidate/hint-iphone-2026-12-11` on December 12, 2026. No merge, push, deployment, account change or live database access occurred.

**Private demo estimate went from 5.5/10 to 7.5/10.** The [prior assessment](handoff-backend-8.md) averaged hosting at 7 and database recovery at 4. I now rate API readiness at 8 for isolation, retry behavior, diagnostics and input checks. I rate database readiness at 7 for the automated rehearsal, stricter checks and rollback plan. A verified local restore, all PostgreSQL cases and the real socket suite would support 8/10 overall. A hosted move and recovery test remain separate work.

## Run in Terminal on Jack's Mac

Use the existing checkout with its locked dependencies, Node 24, pnpm 11.5.0 or a cached Corepack copy, and the PostgreSQL 18 server and client binaries. Leave loopback port 55439 free. No running PostgreSQL service or production secrets are needed.

```bash
cd "$(git rev-parse --show-toplevel)"
./scripts/backend-verify.sh
```

The [verifier](../scripts/backend-verify.sh) replaces `../backend-verify-1212.log` on each run. Check for exit code zero and a final line beginning with `PASS` across every stage. Each run records the checkout commit. Keep a failure log before rerunning if it is needed for diagnosis.

1. The verifier clears inherited database and provider configuration and checks the binaries. The existing [local runner](../lib/db/scripts/run-local-postgres.sh) creates its own temporary cluster, verifies its identity, checks migrations, restores a copy, runs the integration suite and removes the cluster. The verifier requires at least 64 passing cases with none skipped, plus explicit restore and cleanup results.
2. It runs `pnpm --filter @workspace/api-server test` with normal local sockets and then builds the production API. These stages use a synthetic loopback database URL. The test configuration disables checkout environment files during verification.
3. A failed stage stays failed even if the build succeeds. No step contacts Render or requires a remote database.

## Results

| Check | Result on December 12 |
| --- | --- |
| Terminal verifier at `b245eb9` | **FAIL**. Node 24.23.0 and the production API build passed. PostgreSQL 18 tools were absent. Ten test files hit `listen EPERM` on 127.0.0.1. The real API run reported 233 passed, 181 skipped and one timeout, with nine additional setup timeouts. Later commits contain documentation and the optional patch only. |
| Real PostgreSQL and restore | **Pending backend-verify.sh** for the original 62 cases, two new contention cases, migration and restore checks and cluster cleanup. |
| Real sockets | **Pending backend-verify.sh** for the full API suite and its production artifact checks. |
| Supplemental local tests | 351 API tests passed in 34 files with loopback replaced by in-memory HTTP streams. All 64 database tests were skipped here. Eight production artifact checks passed with a temporary IPC transport. Neither substitution is part of the verifier. |
| Verifier and database tooling | 6 verifier tests passed with local stand-ins, including failure propagation, environment isolation and rejecting an incomplete suite. 15 database tooling tests passed. The move runbook's six shell blocks and embedded JavaScript passed syntax checks only. |
| Type checks and app | Shared libraries, API and app type checks passed. 2,393 app tests passed in 216 files. The mobile bundle built with local test settings. All 768 copied iOS files matched and static iOS preflight passed. No app was installed or updated. |
| Branch compatibility | API type checks and 33 Daily and sealed-note tests passed with return included in a temporary copy. After the wording resolution below, the combined app type check and 277 related tests passed. Git whitespace checks passed. |

## What changed

| Commit | Files and behavior |
| --- | --- |
| `b00e9f3` | Brought in `a4cd654` from `job/db-1212`. The access policy, app setup, proxy tests and `render.yaml` support a hop count or trusted addresses. The staged setting is one trusted hop. Confirm that every ingress path uses exactly one trusted proxy before rollout. |
| `981d82e` | Updated `durableBudget.ts`, `deviceSessions.ts`, the app's `deviceSession.ts` and `deviceRecovery.ts`, tests and [access notes](../artifacts/api-server/docs/testflight-access.md). Counter rows are reserved atomically in a consistent order. Only provider admission locks the provider lease table. |
| `c7cbb22` and `b245eb9` | Updated the API entry point, request context, logging, error handler, request limits, routes and tests. The server assigns an ID, returns it in `X-Request-Id` and error JSON, and uses it in structured logs. Process events use `system`. Logs omit credentials, queries, bodies and raw exceptions. Responses omit stacks. |
| `9fc8b7f` | Added `providerCircuit.ts` and updated OpenAI, astrology and NASA adapters, routes and tests. Failed, truncated or incomplete provider replies cannot produce a saved partial reading. An incomplete chart cannot enter the cache. |
| `529aff8` and `b245eb9` | Added the Terminal verifier, tests, isolated Vitest settings and [database move runbook](database-move-runbook.md). Kept the shared database runner unchanged and checked the additional results in the verifier. |
| `6f6d5b9` | Added [the five-language resolution](return-local-midnight.patch) for Scan App Features. This patch is documentation and has no runtime effect until applied during return integration. |

The full file list is available with `git diff --name-status ab56c06..job/backend-2-1212`.

### Defaults chosen for the demo

| Action | Per installation per hour | Per trusted IP per hour | Global ceiling |
| --- | ---: | ---: | ---: |
| Enrollment | 10 | 60 | 1,000 per UTC day |
| Recovery | 8 | 48 | 1,000 per hour |

The app sends a random quota ID shared across local profiles for one UTC hour per API origin. It grants no access. The server stores a digest. Older clients share a bucket by code or, for malformed input, network. A caller can change a client-supplied ID, so the IP limit and global ceiling always apply. A refused reservation rolls back all counters. A wrong code consumes an attempt. See the access notes for environment overrides.

Each provider has an independent in-process circuit. Three qualifying failures close together pause calls for 15 seconds. Rate limiting or a retry hint can pause them sooner. A provider delay is capped at five minutes. One request probes recovery. The app receives `PROVIDER_UNAVAILABLE`, `retryable`, `retryAfter`, `Retry-After` and the request ID. Circuit state resets on process restart. Provider tests used fixtures.

JSON is capped at 100 KiB and supported raw audio at 4 MiB. Questions allow 1,000 characters and follow-ups 2,000, measured before trimming. Configure additional exact origins with comma-separated `HINT_ALLOWED_ORIGINS`. The native localhost origins remain allowed. Origin-free clients still need the normal private-route credentials. Tests cover disallowed origins, preflight, limits, security headers and trusted HTTPS.

## Integration notes for Scan App Features

Git tree comparisons showed no conflicts between this branch and each of `job/db-1212` at `3a8b355`, `job/return-1212` at `eacd0a1`, and the advanced candidate at `e5b38fa`. The database branch contributes only its two documents beyond the changes already here. Do not apply the proxy fix twice.

The new Daily work on `e5b38fa` and return at `eacd0a1` conflict with each other in `artifacts/hint/src/lib/demoReliabilityCopy.ts`. For these exact revisions, retain the candidate's version of this file and apply the supplied patch to it. This keeps the opened-letter counters and averages while changing only the five `dailyPull.reflection` lines to local midnight. The patch was checked against a temporary index and matched the tested file byte for byte. If either revision changes, compare the five entries again. Keep the return branch's local-day logic and tests. Recheck the combined candidate after integration.

The [database move runbook](database-move-runbook.md) covers the reported January 5, 2027 expiry, a write freeze, separate paid target, archive checksum, restore, row and migration comparisons, `/api/health` at 10/10 and rollback before or after writes. The move has not been run. Keep it separate from local verification.
