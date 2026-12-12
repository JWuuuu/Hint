# Backend private demo handoff

**PostgreSQL verification is still open.** The test runner found all 62 integration cases in nine files. It ran none against PostgreSQL. The backup and restore drill did not start. No host, billing, account, live database or installed app changed.

Branch `job/backend-8-1212` starts at `22dd694` in `hint-backend-8`. Scan App Features owns integration. No UI files changed.

## Changes

* `217c183` brings in the isolated Mac database runner, restore guards and recovery index assertions missing from the candidate. Its patch ID matches `409d1c9` from `job/db-1212`. That branch's proxy settings remain separate.
* `4f9b952` adds [the health report](../artifacts/api-server/docs/build-provenance.md), shared deadlines, safe read retries, regression tests and the local Render configuration. If the separate model changes are integrated later, keep the speech body read and every provider call inside the deadline.

The public `GET /api/health` response reports the verified artifact version, applied migration count and expected migration count. The build expects ten migrations. A failed probe reports null counts. A bad digest still gives HTTP 503 even when the counts match. `/api/healthz` stays independent of the database. The app and Render continue to use `/api/readyz`. Concurrent readiness and health requests share one probe.

The ledger read has 2.5 seconds inside a three-second response deadline. Tarot follow-ups have 11.5 seconds and structured readings have 12.5 seconds. Chart and NASA requests have 15 seconds. The remaining provider calls have 20 seconds. These limits cover body reads. A transient connection failure or HTTP 502, 503 or 504 can trigger one more ledger or NASA read after 150 ms within the same deadline. Cancellation, rate limits and an upstream Retry-After stop automatic retries. A dated visual keeps its original date. Paid provider calls, enrollment and writes have no new automatic replay.

[render.yaml](../render.yaml) sets the API service to the paid Starter plan. The pre-deploy command runs migrations and verifies the ledger before starting the API. The database plan is unchanged. Applying the Blueprint would affect billing. No configuration was applied.

## Checks on December 12, 2026

| Check | Result |
| --- | --- |
| Shared declarations, API TypeScript, production API build | Passed with Node 24.23.0 and pnpm 11.5.0. The bundler flagged the 3.4 MB server entry size. |
| API Vitest | 305 passed, zero failed and 62 PostgreSQL cases skipped. Local HTTP fixtures used an in-process stream adapter. A normal listener returned `EPERM`. |
| Production artifact identity | Eight passed using copies of the test and a child-process messaging adapter. This included stale or missing metadata, the new endpoint while draining and authentication on private routes. |
| Database script tests | 15 passed. Eight use a simulated migration ledger and seven verify refusal of unsafe restore inputs. |
| Static checks | Render YAML parsed. Plan, health path, migration verification and database binding matched. Both shell scripts passed Bash syntax checks. Git whitespace checks passed. |

Local artifact SHA-256 was `7d916df9168451f67297b6e3ba50c26a904891280d6519b4298543d29d7e9cb8`. Expected schema SHA-256 was `ff183d1ec7189ef4aca097e8c832d9f42cd62cdeceb6247d0a472bee61a2d48f`. Compare a deployed service with the artifact actually built for that deployment.

## Remaining verification

Automatic approval review rejected execution of `/bin/bash lib/db/scripts/run-local-postgres.sh` outside the sandbox because elevated execution is disabled. Inside the sandbox the script exited 1 because PostgreSQL 18 is absent. Local TCP and Unix socket probes also returned `EPERM`. No cluster started. A repeat run needs Node 24, PostgreSQL 18, the locked dependencies, local sockets and a free loopback port 55439.

```sh
/bin/bash lib/db/scripts/run-local-postgres.sh
```

Require a successful restore, all 62 integration tests passing with zero skipped, exit zero and temporary cluster shutdown. The installation access suite now compares the health response with an independent ledger count. Also verify real host startup and provider failures after a separately approved deployment.

**Private demo estimate** is 4.5 to 5.5 out of 10, averaging [hosting and database readiness](quality-goal.md) equally. Hosting moves from 5 to 7 for bounded requests and the staged configuration. Database recovery stays at 4 pending the live rehearsal. On the phone, open after an idle period, complete enrollment once, interrupt a request on cellular and retry. Confirm a single saved letter and that existing letters survive relaunch.
