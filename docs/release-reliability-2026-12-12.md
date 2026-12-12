# Hint release verification, December 12

Keep this candidate in private beta. The local checks below cover an isolated copy of the working tree based on 7b545ea. That commit alone does not contain the changes. Repeat against one reviewed revision after the other edits land.

## Live observations

At about 7:08 a.m. Chicago time the public readiness URL showed a Render startup page before returning ready. Once warm, health and readiness both returned HTTP 200 with JSON. The browser navigation checks took about 260 ms and 96 ms respectively. The wake-up duration was not measured precisely.

| API fingerprint | Live health response | Isolated local build |
| --- | --- | --- |
| Build | b63c4b163e0755d8526469f26caa85b9dcfc0382321ee3ea6c34fde20cb2cace | e6555270caf2fc16418c5fb7a87f39f331a16a6117a52c5db7bc35c46909d360 |
| Expected schema | d1838b307e2e4c4a9b369b4e4309aa9407eb6ebc4c3b2c75033be2a9935a73fe | ff183d1ec7189ef4aca097e8c832d9f42cd62cdeceb6247d0a472bee61a2d48f |

The live schema digest exactly matches the first nine local migrations. The tenth adds device recovery. A digest reports the server's expectations. It cannot establish whether a newer migration already exists in the database. Leave recovery off until the intended API and database pass a real transfer and retry.

The Apple association URL on www.mydailyhint.com served HTTP 200 with HTML. The download page displayed navigation without the beta landing content. The local web build passed the association and landing checks. Confirm the deployed website build and routing before sharing links.

## Local results

* 2,161 app tests and 34 release script tests passed. Both TypeScript checks and the mobile and API builds passed. The largest JavaScript chunk still triggered a warning.
* 289 backend tests passed with in-memory HTTP for routes. Eight build identity checks passed with in-process HTTP and child process messaging. All 62 PostgreSQL cases remain unverified.
* The existing iOS web folder had 73 missing or changed files and 64 stale ones. An isolated sync matched all 767 web files. The shared generated folder was left alone. Regenerate from the reviewed revision before installation.
* All six app Swift files type-checked for arm64 iOS 16.4 in release and debug configurations. The simulator was unavailable and Swift package cache writes were blocked. No signed build or device run.
* The iOS workflow now runs six WebKit scenarios against the isolated API and PostgreSQL before packaging. The test bundle uses a same-origin proxy and stays outside the release output. Discovery and the separate build passed locally. Loopback listeners were blocked and WebKit could not launch, so execution remains pending.

## Release handoff

1. Run the [iPhone source checks](iphone-candidate.md) on a clean reviewed candidate. Require the isolated restore, browser, integration and native artifact checks to pass. Check the shared generated assets again after the final sync.
2. After an authorized deployment, take the artifact digest from the approved API build's build-provenance.json. Use the digest of the actual deployment artifact because source maps can vary by build location. From artifacts/hint run this read-only check with the prefix included.

   ```sh
   node scripts/check-live-release.mjs --live "sha256:$APPROVED_API_ARTIFACT_SHA256"
   ```

   Run once after idle and once warm. The ten-second probe checks the expected build, migration list, readiness, association and landing page. Investigate failures before distribution. A successful warm probe alone does not establish cold-start reliability.
3. For a readiness warning, correlate the build and schema with deployment logs. Check pool connectivity, migration status or missing metadata according to the recorded reason. Verify the recovery event and a successful request. Confirm incident delivery separately. No alerts or native crash reports were sent in this check.
4. On signed phones verify a fresh install and an upgrade, enrollment, saved history, offline recovery, consent withdrawal and a shared link. Confirm data recovery with an isolated restore before relying on backups.
