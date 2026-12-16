import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

// Runs the tests inside the Workers runtime, with the same cloudflare.config.ts we deploy.
export default defineConfig({
  plugins: [cloudflareTest({ config: true })],
  // The first call starts the Workers runtime, which can take over 5 seconds on a laptop.
  test: { testTimeout: 20_000 },
});
