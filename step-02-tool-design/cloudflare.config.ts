import { bindings, defineConfig } from "cf/config";
// "cf-worker" imports the Worker's shape for its types, not its running code.
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
  worker: {
    name: "learn-mcp-step-02",
    // The day this step was created, in UTC. It fixes which Workers runtime behaviour we get.
    compatibilityDate: "2026-12-16",
    entrypoint,
    // Keep request logs in the Cloudflare dashboard, so a failed call can be investigated.
    observability: { enabled: true },
    env: {
      // Workers KV keeps the notes, so every copy of the Worker sees the same data.
      NOTES: bindings.kv({ id: "51b04693aca04ef5a82551e8b1235c35" }),
    },
  },
});
