import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Unit tests cover the plain TypeScript modules in lib/. Screens are checked
// by type checking, lint and the web build screenshots until M3 adds
// component tests.
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL(".", import.meta.url)) },
  },
  test: {
    include: ["test/**/*.test.ts"],
    environment: "node",
  },
});
