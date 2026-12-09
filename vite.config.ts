import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  base: "./",
  plugins: [react()],
  test: {
    include: [
      "tests/unit/**/*.test.{ts,tsx}",
      "tests/property/**/*.test.ts",
      "tests/integration/**/*.test.{ts,tsx}",
    ],
    environment: "node",
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}"],
      reporter: ["text", "lcov"],
      thresholds: {
        "src/engine/**/*.ts": { lines: 95, branches: 95, perFile: true },
        "src/players/**/*.ts": { lines: 95, branches: 95, perFile: true },
        "src/application/**/*.ts": { lines: 95, branches: 95, perFile: true },
      },
    },
  },
});
