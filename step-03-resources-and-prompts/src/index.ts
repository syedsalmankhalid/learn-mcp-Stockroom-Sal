import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { registerNotePrompts } from "./prompts.ts";
import { registerNoteResources } from "./resources.ts";
import { registerNoteTools } from "./tools.ts";

// The factory: the handler calls this for every request, so no two requests share a server.
function createServer(): McpServer {
  const server = new McpServer({ name: "learn-mcp-step-03", version: "1.0.0" });
  // The same notes, three ways: the model picks tools, the app or user picks resources, the user picks prompts.
  // Creating or deleting a note changes the resource list, so clients that are listening get told.
  registerNoteTools(server, () => handler.notify.resourcesChanged());
  registerNoteResources(server);
  registerNotePrompts(server);
  return server;
}

// Created once when the Worker starts. It holds no request data, and serves /mcp by default.
const handler = createMcpHandler(createServer);

export default {
  fetch(request, env, ctx) {
    return handler(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
