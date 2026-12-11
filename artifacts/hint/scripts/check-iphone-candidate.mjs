import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseEnv } from "node:util";
import { validateReleaseConfig } from "./release-config.mjs";

const app = resolve(import.meta.dirname, "..");
const root = resolve(app, "../..");
function git(...args) {
  return execFileSync("git", ["--no-optional-locks", "-C", root, ...args], { encoding: "utf8" }).trim();
}

function checkCandidate(expected) {
  if (process.argv.length !== 3 || !/^[0-9a-f]{40}$/.test(expected)) {
    throw new Error("Pass the full reviewed commit SHA as the only argument.");
  }
  if (git("rev-parse", "--show-toplevel") !== root) throw new Error("Run this script from a Hint checkout.");
  const head = git("rev-parse", "HEAD");
  if (head !== expected) throw new Error(`Wrong checkout. Expected ${expected}, found ${head}.`);
  if (git("status", "--porcelain")) throw new Error("Review uncommitted changes before building this candidate.");

  let config;
  try {
    config = parseEnv(readFileSync(resolve(app, ".env.mobile"), "utf8"));
  } catch {
    throw new Error("Missing or unreadable artifacts/hint/.env.mobile in this checkout.");
  }
  validateReleaseConfig(config);
  console.log(`Checked iPhone source ${head} in ${root}`);
  console.log("No build or installation was performed.");
}

try {
  checkCandidate(process.argv[2]);
} catch (error) {
  console.error(`iPhone preflight blocked: ${error.message}`);
  process.exitCode = 1;
}
