import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { createNote } from "../src/notes.ts";

// DELIBERATELY BAD, for the comparison in TOOL-DESIGN.md. The server never registers this tool.
// It is create_note with a vague name, no description, a loose schema and no annotations.
export function registerBadTool(server: McpServer): void {
  server.registerTool("do_stuff", { inputSchema: z.object({ data: z.string(), type: z.string().optional() }) }, async ({ data }) => {
    await createNote({ account: "unknown", kind: "other", text: data });
    return { content: [{ type: "text", text: "ok" }] };
  });
}
