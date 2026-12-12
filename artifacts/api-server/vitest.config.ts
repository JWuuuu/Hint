import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  // Local rehearsals must never load a local checkout's service or database secrets.
  envDir: process.env.HINT_VERIFY_LOCAL === "1" || process.env.HINT_ISOLATED_DB === "1" ? false : undefined,
  test: {
    // Avoid many concurrent app imports and listeners on the verification Mac.
    maxWorkers: process.env.HINT_VERIFY_LOCAL === "1" ? 3 : undefined,
    // Integration suites share the PostgreSQL fixture and its global provider lease quota.
    fileParallelism: process.env.HINT_ISOLATED_DB !== "1",
    // The canonical test command runs this node:test suite with its own runner.
    exclude: [...configDefaults.exclude, "build.provenance.test.mjs"],
  },
});
