# Website and iPhone links

**Ready for Scan App Features to merge** on `job/web-ready-1214`, based on `49b36378`. I score local release readiness **6/10 before and 8/10 after**. Production remains unverified. The reported HTML response on the public association path will still need a deployment and an edge check. No website, project setting or account was changed.

## Local evidence

I built the candidate from the repository root with Node 24, pnpm 11.5.0, frozen offline dependencies and `pnpm run build:web`. The build completed with a large chunk warning. The existing Vite build already emits the right files. I added an offline [output and route check](../artifacts/hint/scripts/check-web-ready.mjs) and [failure cases](../artifacts/hint/scripts/check-web-ready.test.mjs). The website UI is unchanged.

| File in artifacts/hint/dist/public | Result |
| --- | --- |
| `.well-known/apple-app-site-association` and `apple-app-site-association.json` | Both 296 bytes and identical. SHA-256 `adf318ea8e8daad9aa740b5f15a3c3899d2107e651026e1cc05c2722e0f315fb` |
| `download.html` | 2,878 bytes. Contains the download landing markup and a built JS entry. SHA-256 `a94e64e093fa0fc9e288ad286a39cf41817aff57905781a3cd82d3f1ea0a6114` |

The app identifier is `6KG75NA257.com.mydailyhint.app`. Its allowed paths are `/download` and `/app/compatibility/invite/*`. The [host configuration](../vercel.json) rewrites the extensionless URL to the JSON file and sets `Content-Type: application/json`. It rewrites `/download` to `/download.html`. Both precede the website fallback. These checks verify build output and configuration. Only an actual HTTPS response verifies deployed routing.

## Jack's release steps

1. Keep the existing production deployment URL and commit for rollback. Have Scan App Features integrate the approved changes. Record the exact integrated commit with `git rev-parse HEAD`. Run these checks on that revision at the repository root.

   ```sh
   corepack enable
   corepack prepare pnpm@11.5.0 --activate
   pnpm install --frozen-lockfile
   pnpm run build:web
   node artifacts/hint/scripts/check-web-ready.mjs
   node --test artifacts/hint/scripts/check-{web-ready,receipt-links,live-release}.test.mjs
   ```

2. In Vercel select the project whose production domains include `www.mydailyhint.com`. Confirm the linked repository is `JWuuuu/Hint`, Root Directory is the repository root, framework is Vite, Node is 24.x, build command is `pnpm run build:web`, output directory is `artifacts/hint/dist/public`, and the install command matches `vercel.json`. Use the existing production environment. Check that no redirect, domain rule or deployment protection intercepts the two public routes.
3. When Jack authorizes publication, make the approved revision available on the configured production branch. In Deployments check the full source SHA. If the Git integration already built that commit for Production, verify it directly. If a fresh build is needed, select that exact deployment, open its actions menu, choose Redeploy, select Production, clear Use existing Build Cache, and confirm. If the commit is absent, stop and publish the correct source first. Redeploying an older commit rebuilds the older files.
4. Once Ready, check the build log for the website command, the output directory, and that the production alias points to the approved deployment. Run these read-only checks from the repository root. They were left for Jack.

   ```sh
   export VITE_API_BASE_URL=https://api.mydailyhint.com
   export VITE_HINT_PUBLIC_URL=https://www.mydailyhint.com
   export VITE_HINT_DOWNLOAD_URL=https://www.mydailyhint.com/download
   export HINT_ASSOCIATED_DOMAIN=www.mydailyhint.com
   export HINT_APPLE_TEAM_ID=6KG75NA257
   node artifacts/hint/scripts/check-receipt-links.mjs --live
   curl -fsS -D - https://www.mydailyhint.com/.well-known/apple-app-site-association
   curl -fsS -D - https://www.mydailyhint.com/download
   ```

5. Require the script to pass and both GETs to return 200 directly. Check JSON content type, exact app ID and both paths for the first. For the second require HTML containing `data-hint-download` and a module script. A 200 app shell, login page, redirect or HTML body on the JSON path fails. Inspect alias, rewrite order, output files and hosting protection before retrying.
6. With a signed build containing `applinks:www.mydailyhint.com`, tap a newly shared link from Messages or Notes. Check a receipt and an unexpired invite. Test the download fallback on a device without Hint. Use an update or a separate test device to preserve saved letters. If the origin is correct but opening still fails, check Apple's cached association and the signed entitlement before another deployment.
7. If the deployment breaks a working production route, restore the recorded previous deployment through the project's production rollback action. Recheck both public URLs and the homepage. Record the SHA, deployment URL, headers, timestamp and device outcome. A rollback can restore the original HTML issue, so leave link readiness open until all checks pass.
