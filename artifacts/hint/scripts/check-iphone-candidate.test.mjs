import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("preflight checks the exact source and mobile config without invoking an installer", t => {
  const root = mkdtempSync(join(tmpdir(), "Hint candidate "));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const app = join(root, "artifacts/hint");
  mkdirSync(join(app, "scripts"), { recursive: true });
  for (const file of ["check-iphone-candidate.mjs", "release-config.mjs"]) {
    copyFileSync(join(import.meta.dirname, file), join(app, "scripts", file));
  }
  const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
  git("init", "-q");
  writeFileSync(join(root, ".gitignore"), ".env.mobile\n");
  git("add", ".");
  git("-c", "commit.gpgsign=false", "-c", "user.name=Fixture", "-c", "user.email=test@example.org", "commit", "-qm", "Candidate");
  const sha = git("rev-parse", "HEAD");
  const run = (...args) => spawnSync(process.execPath, [join(app, "scripts/check-iphone-candidate.mjs"), ...args], { encoding: "utf8" });
  const blocked = (pattern, ...args) => {
    const result = run(...args);
    assert.equal(result.status, 1);
    assert.match(result.stderr, pattern);
  };
  blocked(/full reviewed commit/);
  blocked(/full reviewed commit/, "--latest");
  blocked(/Wrong checkout/, "0".repeat(40));
  blocked(/Missing or unreadable/, sha);
  const mobile = join(app, ".env.mobile");
  writeFileSync(mobile, "VITE_API_BASE_URL=https://example.com\n");
  blocked(/public HTTPS/, sha);
  writeFileSync(mobile, [
    "VITE_API_BASE_URL=https://api.mydailyhint.com",
    "VITE_HINT_PUBLIC_URL=https://mydailyhint.com",
    "VITE_HINT_DOWNLOAD_URL=https://mydailyhint.com/download",
    "HINT_APPLE_TEAM_ID=ABCDE12345",
    "HINT_ASSOCIATED_DOMAIN=mydailyhint.com",
  ].join("\n"));
  const result = run(sha);
  assert.equal(result.status, 0, result.stderr);
  assert.ok(result.stdout.includes(sha));
  assert.doesNotMatch(result.stdout, /ABCDE12345/);
  writeFileSync(join(app, "extra.ts"), "export const unseen = true;");
  blocked(/uncommitted changes/, sha);
});
