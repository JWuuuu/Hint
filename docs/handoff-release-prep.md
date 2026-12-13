# Release preparation handoff

**Ready for Scan App Features to review and merge as documentation only.** Branch `job/release-prep-1213` starts at `882234c2`. Commit `519de1a1` adds both procedures. No app, API, database or Render configuration changes.

**Release preparation estimate goes from 5/10 to 8/10.** The starting material covered a database move and tester copy. The new documents connect the in-place migration, exact deployed API, signed archive and beta decision. A 9 needs an independent operator to rehearse the full procedure, including rollback, and record results. The [release and device scores](quality-goal.md) still require evidence from the intended environment.

| Read in order | Decision |
| --- | --- |
| [Render migration 10 and API release](release/render-migration-10.md) | Verify a recoverable backup before deployment. Require matching ledger digests, column and index, the deployed artifact hash, and private and public health at 10/10. Keep the new app away from an API that can misdirect older Daily edits. |
| [TestFlight checklist](release/testflight-checklist.md) | Reserve a build, verify bundled assets, inspect the signed archive and privacy report, prepare the fields and test the processed build on iPhone and iPad. Includes links to existing bilingual tester and reviewer notes. |

## Verified locally

- Static iOS source preflight passed on Node 24.23.0. All 12 tests for candidate selection, release configuration and permission checks passed, including blocked inputs.
- The documented health probe accepted valid internal and HTTPS fixtures. It blocked 14 failures including mismatched counts, bad provenance, a timeout and a second-pass outage. All responses were simulated in memory.
- All ten numbered SQL files produced the documented schema digest. The four Render stages and settings match the Blueprint. Both iOS configurations, seven privacy types, purposes, linkage, tracking and required reasons match the project and manifest.
- Checked ten Bash blocks and two embedded JavaScript programs for syntax, checked local links and ran Git whitespace checks. The backup, database and signing commands were not executed.

## Still open

The [integration log](integration-log-1212.md) reports a successful isolated backend run at `e8cce605`. The only difference through this job's base is that log. No hosted backup, migration or release has been verified. Check database lifetime and the actual ingress path. The current Blueprint omits `HINT_TRUSTED_PROXIES` despite the older access notes.

The source says 1.0 (2). The next build, signing team, associated domain, approved privacy answers, reviewer access and real device results remain unconfirmed. Build 3 is illustrative. No browser, website, PostgreSQL, device or Simulator run, signed archive, upload, invitation, push, deployment or merge occurred during this job.
