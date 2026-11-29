import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Integration suites share the PostgreSQL fixture and its global provider lease quota.
    fileParallelism: process.env.HINT_ISOLATED_DB !== "1",
    // The canonical test command runs this node:test suite with its own runner.
    exclude: [...configDefaults.exclude, "build.provenance.test.mjs"],
  },
});
