# Private iPhone candidate

## Check the source

Use Node 24 from the intended checkout root. Set `REVIEWED_SHA` to the full commit recorded by the reviewer. Reading HEAD to populate that variable would also accept a stale checkout.

```sh
node artifacts/hint/scripts/check-iphone-candidate.mjs "$REVIEWED_SHA" &&
node artifacts/hint/scripts/check-ios-release.mjs --static &&
(cd artifacts/hint && node scripts/check-mobile-env.mjs mobile)
```

The first check compares the local commit, checks for uncommitted files and validates the checkout’s ignored `artifacts/hint/.env.mobile`. The last check validates the effective build environment, including overrides. Confirm the API and public domains belong to the intended release. Keep configuration values out of the report.

The Mac cable helper defaults to a separate build folder. Its `--latest` option switches that folder to main. For an authorized install, pass the checked checkout explicitly and enable pipeline failure detection so an Xcode error cannot be hidden by `tail`. Connect only the intended unlocked test phone. Run from the same root with the checks above passing.

```sh
node artifacts/hint/scripts/check-iphone-candidate.mjs "$REVIEWED_SHA" &&
/bin/zsh -o PIPE_FAIL "$HOME/Projects/install-hint-on-iphone.sh" "$PWD"
```

A cable install is a debug build. Record the device, OS, commit, build number and test results. Confirm the distribution build separately before inviting testers.

## Verify access

1. Run the isolated browser suite from `artifacts/hint` with `node scripts/run-app-api-qa.mjs`, using the disposable database and local production assets described by the runner. It checks a fresh code form, exactly one enrollment, reload with the same identity, and ten legacy requests sharing an invitation followed by a rate limit. Use a fresh disposable database and a single worker. Avoid starting the capacity test across an hour boundary.
2. Check the deployed invitation limits, remaining slots and network budget. The [API defaults](../artifacts/api-server/docs/testflight-access.md#deployment-configuration) allow ten attempts per installation and 60 per network each hour, with 1,000 globally per day. One wrong code consumes one attempt. Leave headroom by staggering signups. Keep a separate valid reviewer invite available.
3. Check service readiness after idle time and time a real connection against the ten-second enrollment timeout. Verify the database lifetime, backups, restore plan and model availability in the hosting account. Confirm profile and reading history survive a restart.
4. Verify the reviewer can enter with a fresh identity. Check privacy, support and download links on a phone, plus review instructions and the next available build number.

## Test the signed phone build

1. Run a fresh install on a clean test device and an upgrade on a different test device. Check launch, consent, wrong code, retry, relaunch, offline recovery and existing history.
2. Visit Daily before opening Today. Reveal explicitly and confirm the same card and note on both pages after a reload. Check the reset boundary and check-in credits.
3. On small and large screens, test both themes and large text. Check keyboard lag, long presses, magnifier, label and badge overlap, mascot placement, heat after several minutes, and Reduce Motion.
4. Finish a seven-card spread. Check the first card for stutter, drag, selection, reveal, interpretation failure, retry, History, receipt, Skip and native sharing. Deny Photos access and verify a way back.
5. Test Ask by text and voice. Deny microphone and speech permissions, allow them again, dictate beyond 45 seconds, pause mid-sentence, background the app and retry a failed turn. Check for missing or duplicated words.
