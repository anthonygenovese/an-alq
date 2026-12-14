// SPDX-License-Identifier: MIT
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["test/**/*.test.ts"],
    testTimeout: 60_000,
    coverage: {
      provider: "v8",
      reporter: ["text", "text-summary"],
      include: ["src/**/*.ts"],
      // bin.ts only forwards process.argv to main().
      exclude: ["src/bin.ts"],
      thresholds: { lines: 85, statements: 85, functions: 85, branches: 75 },
    },
  },
});
