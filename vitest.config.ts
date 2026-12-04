import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: { environment: "node", include: ["tests/**/*.test.ts"] },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      // "server-only" verhindert Importe im Browser; in Tests ohne Bedeutung.
      "server-only": path.resolve(__dirname, "tests/stubs/empty.ts"),
    },
  },
});
