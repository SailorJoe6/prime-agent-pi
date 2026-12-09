import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    testTimeout: 30000, // 30 seconds for API calls
  },
  resolve: {
    alias: [{ find: /^@earendil-works\/pi-ai$/, replacement: fileURLToPath(new URL("./src/index.ts", import.meta.url)) }],
  },
});
