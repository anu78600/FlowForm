import { fileURLToPath } from "node:url"

import { defineConfig } from "vitest/config"

export default defineConfig({
  resolve: {
    alias: {
      "@/": fileURLToPath(new URL("./src/", import.meta.url)),
      // `server-only` throws when imported outside a React Server environment;
      // tests run server modules directly, so it is replaced with an empty module.
      "server-only": fileURLToPath(new URL("./tests/stubs/server-only.ts", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    // Each database test file boots its own in-process PostgreSQL and applies
    // every migration, which takes a few seconds.
    testTimeout: 30_000,
    hookTimeout: 120_000,
  },
})
