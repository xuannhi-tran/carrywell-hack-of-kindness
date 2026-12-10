import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./", import.meta.url)),
      "server-only": fileURLToPath(new URL("./tests/stubs/server-only.ts", import.meta.url)),
    },
  },
  test: {
    // Provider pauses are process-wide; each test starts with none.
    setupFiles: ["tests/setup.ts"],
    // Safe test defaults; no real keys. Integration tests talk to the local Docker DB.
    env: {
      NODE_ENV: "test",
      DATABASE_URL: "postgres://postgres:postgres@localhost:54329/carrywell",
      SESSION_SECRET: "test-session-secret-at-least-32-characters",
      OPENAI_API_KEY: "test-openai-key",
      TYPESAFE_API_KEY: "test-typesafe-key",
      LANGSMITH_TRACING: "false",
      CONFIG_VERSION: "v2",
    },
    projects: [
      {
        extends: true,
        test: { name: "unit", include: ["tests/unit/**/*.test.ts"], environment: "node" },
      },
      {
        extends: true,
        test: {
          name: "integration",
          include: ["tests/integration/**/*.test.ts"],
          environment: "node",
          globalSetup: ["tests/integration/global-setup.ts"],
          env: { DATABASE_URL: "postgres://postgres:postgres@localhost:54329/carrywell_test" },
          fileParallelism: false,
          testTimeout: 30_000,
        },
      },
    ],
  },
});
