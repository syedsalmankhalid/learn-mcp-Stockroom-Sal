import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { registerNoteTools } from "./tools.ts";

// The factory: the handler calls this for every request, so no two requests share a server.
function createServer(): McpServer {
  const server = new McpServer({ name: "learn-mcp-step-03", version: "1.0.0" });
  registerNoteTools(server);
  return server;
}

// Created once when the Worker starts. It holds no request data, and serves /mcp by default.
const handler = createMcpHandler(createServer);

export default {
  fetch(request, env, ctx) {
    return handler(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
