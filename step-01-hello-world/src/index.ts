import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { z } from "zod";

// The factory: the handler calls this for every request, so no two requests share a server.
function createServer(): McpServer {
  const server = new McpServer({ name: "learn-mcp-step-01", version: "1.0.0" });

  server.registerTool(
    "greet",
    {
      title: "Greet someone",
      // The model reads this description to decide when to call the tool.
      description: "Return a friendly greeting from Stockroom for one person. Use it when the user asks to greet or say hello to someone by name.",
      inputSchema: z.object({
        name: z.string().trim().min(1).max(100).describe("Name of the person to greet, for example Ayesha"),
      }),
      outputSchema: z.object({ greeting: z.string() }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ name }) => {
      const greeting = `Hello, ${name}! Welcome to Stockroom.`;
      return {
        content: [{ type: "text", text: greeting }],
        structuredContent: { greeting },
      };
    },
  );

  server.registerTool(
    "get_time",
    {
      title: "Get the current time",
      description: "Return the current date and time in one timezone. Use it when the user asks what time or date it is now. It uses UTC if no timezone is given.",
      inputSchema: z.object({
        timezone: z.string().min(1).max(64).optional().describe("IANA timezone name, for example Asia/Karachi or Europe/London"),
      }),
      outputSchema: z.object({
        timezone: z.string(),
        localTime: z.string(),
        utc: z.string().describe("The same moment as an ISO 8601 UTC timestamp"),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ timezone = "UTC" }) => {
      const now = new Date();
      let localTime: string;
      try {
        localTime = new Intl.DateTimeFormat("en-GB", { dateStyle: "full", timeStyle: "long", timeZone: timezone }).format(now);
      } catch {
        // Intl throws on an unknown timezone. Tell the model how to fix its call.
        return {
          isError: true,
          content: [{ type: "text", text: `Unknown timezone "${timezone}". Use an IANA name such as Asia/Karachi, or leave it out for UTC.` }],
        };
      }
      return {
        content: [{ type: "text", text: `${localTime} (${timezone})` }],
        structuredContent: { timezone, localTime, utc: now.toISOString() },
      };
    },
  );

  return server;
}

// Created once when the Worker starts. It holds no request data, and serves /mcp by default.
const handler = createMcpHandler(createServer);

export default {
  fetch(request, env, ctx) {
    return handler(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
