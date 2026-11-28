import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    testTimeout: 20_000,
    hookTimeout: 30_000,
    // Both describe blocks share one emulator project, so they must not run in parallel.
    fileParallelism: false,
  },
});
