import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite";

// cf uses Vite to bundle the Worker. The plugin reads cloudflare.config.ts.
export default defineConfig({ plugins: [cloudflare()] });
