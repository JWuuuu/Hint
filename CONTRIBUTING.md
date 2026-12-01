# Developing Hint together

Use the existing React, TypeScript, Capacitor, Node API and PostgreSQL workspaces. Keep feature changes scoped to their owners in `artifacts/hint/src/README.md`. Preserve approved layouts, artwork, saved readings, public asset URLs and human authorship.

## Set up once

Clone https://github.com/JWuuuu/Hint once with Git. An existing Git checkout can fetch new commits without downloading another repository archive. A ZIP download has no Git history and cannot be updated with `git pull`; keep any local edits before moving to a clone.

```sh
git clone https://github.com/JWuuuu/Hint.git
cd Hint
git config pull.ff only
git status --short
git fetch origin
git switch main
git pull --ff-only origin main
```

The integration candidate is subject to owner approval. Until its exact commit is published and accepted, `main` remains the shared remote baseline. After approval, the coordinator provides the branch and full commit to use. Fetch that branch and verify `git rev-parse HEAD` before starting a topic from it. Do not treat the most recently named branch as accepted.

Use Node 24 and the exact pnpm version in `package.json` (11.5.0). Install with `pnpm install --frozen-lockfile`. Configure local values using `.env.example` and `artifacts/hint/.env.mobile.example`. Keep real provider credentials, database URLs, signing files and personal data outside Git.

## Update incrementally

Start with `git status --short`. Commit intentional local work on its own topic before switching branches. If a checkout has unfinished work, stop and coordinate; do not overwrite it, clean it, or reset it to obtain an update.

```sh
git fetch origin
git switch main
git pull --ff-only origin main
git switch -c feature/short-description
```

`fetch` transfers missing Git objects; `pull --ff-only` advances a clean shared branch only when it can do so without a merge. If fast-forwarding fails, retain both histories and ask the integration owner to reconcile them. Update an existing feature branch by reviewing and merging its agreed upstream locally; do not force-push or rewrite another contributor's commits.

Agree on exact files and one writer before editing shared configuration, schemas, lockfiles or another person's feature. Record the base commit, changed paths, verification and remaining limits in each handoff. Commit coherent changes with the contributor's configured human name and email. Stage named files and inspect `git diff --cached` and `git diff --cached --check` before committing.

## Verify a candidate

```sh
pnpm install --frozen-lockfile
pnpm run typecheck
pnpm --filter @workspace/hint exec vitest run
pnpm --filter @workspace/hint exec node --test scripts/release-config.test.mjs scripts/check-native-assets.test.mjs scripts/ios-build-config.test.mjs
pnpm --filter @workspace/hint run check:ios:source
pnpm run build:web
pnpm run build:api
```

Run API tests against a separately initialized local PostgreSQL fixture, never a production database. Set `HINT_ISOLATED_DB=1` and its loopback `DATABASE_URL`; run migrations twice, `pnpm --filter @workspace/db run migrate:check`, and `pnpm --filter @workspace/api-server test`. The integration guards require the exact synthetic fixture: host `127.0.0.1`, port `55439`, user `hint_test`, password `isolated-test-only`, database `hint_quality`. These values are only for the disposable local test database. The isolated-fixture configuration runs test files serially because they share database state. Also run `pnpm --filter @workspace/api-server exec node --test build.provenance.test.mjs`. Keep fixture credentials outside Git and stop the local database after verification.

Run the production Playwright suite and gesture checks for affected user journeys. Record failures and skips as well as passes. Browser phone emulation is separate from physical-device acceptance. Mobile configuration and asset-copy checks do not establish Xcode compilation, signing, installation or a successful device journey. A Mac owner must perform the frozen install and native checks at the exact approved revision.

## Submission and deployment

Review the full outgoing tree and commit range, including binary metadata and archive members. Exclude private documents, local reports, credentials, signing material and unnecessary generated output. Preserve legitimate credits, required privacy disclosures, provider configuration names and technical references. Existing tracked files are not removed by adding an ignore rule.

Push only the specifically approved branch after the owner approves its exact commit and the live deployment settings have been checked. Never use `--all`, `--mirror`, or `--force` for synchronization. Repository visibility, a branch push, a pull request, a merge, hosting previews and production deployment are separate decisions. A branch push can trigger external hosting even when GitHub Pages is manual; a draft pull request does not prevent previews.

Do not upload local coordination or recovery material. Preserve original source and artwork privately when proposing any publication-boundary change. Teammates should fetch and pull subsequent accepted commits using the same clone.
