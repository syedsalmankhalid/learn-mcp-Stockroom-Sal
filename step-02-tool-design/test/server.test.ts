import { env, exports } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import type { Note, NoteSummary } from "../src/notes.ts";

const PROTOCOL_VERSION = "2026-07-28";

interface ToolResult<T = unknown> {
  content: { type: string; text: string }[];
  structuredContent?: T;
  isError?: boolean;
}

// Sends one JSON-RPC request to /mcp, the way an MCP client does.
async function rpc<T>(id: number, method: string, params: Record<string, unknown> = {}): Promise<T> {
  const headers: Record<string, string> = {
    // A real HTTP client sets Host itself. The handler checks it, so the test supplies it.
    host: "localhost",
    "content-type": "application/json",
    accept: "application/json, text/event-stream",
    "mcp-protocol-version": PROTOCOL_VERSION,
    "mcp-method": method,
  };
  if (typeof params.name === "string") headers["mcp-name"] = params.name;

  const response = await exports.default.fetch("http://localhost/mcp", {
    method: "POST",
    headers,
    body: JSON.stringify({
      jsonrpc: "2.0",
      id,
      method,
      params: {
        ...params,
        // There is no handshake, so every request says who is calling and what it supports.
        _meta: {
          "io.modelcontextprotocol/protocolVersion": PROTOCOL_VERSION,
          "io.modelcontextprotocol/clientInfo": { name: "test", version: "1.0.0" },
          "io.modelcontextprotocol/clientCapabilities": {},
        },
      },
    }),
  });
  const text = await response.text();
  expect(response.status, text).toBe(200);
  // The server may answer with plain JSON or with a one-message event stream.
  const json = text.startsWith("{") ? text : (text.match(/^data: (\{.*)$/m)?.[1] ?? "");
  const message = JSON.parse(json) as { id: number; result: T };
  expect(message.id).toBe(id);
  return message.result;
}

const callTool = <T = unknown>(name: string, args: Record<string, unknown>, id = 1) =>
  rpc<ToolResult<T>>(id, "tools/call", { name, arguments: args });

// A well-formed ID that no note has.
const MISSING_ID = "1234567890123-abcdef12";

async function save(account: string, text: string, kind = "call"): Promise<Note> {
  const result = await callTool<Note>("create_note", { account, text, kind });
  expect(result.isError, result.content[0]?.text).toBeFalsy();
  return result.structuredContent!;
}

beforeEach(async () => {
  const { keys } = await env.NOTES.list();
  await Promise.all(keys.map(({ name }) => env.NOTES.delete(name)));
});

describe("learn-mcp-step-02", () => {
  it("lists the four tools with descriptions and safety hints", async () => {
    interface Tool {
      name: string;
      description?: string;
      annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean };
    }
    const { tools } = await rpc<{ tools: Tool[] }>(1, "tools/list");
    const hints = tools.map((t) => [t.name, t.annotations?.readOnlyHint, t.annotations?.destructiveHint]);
    expect(hints.sort()).toEqual([
      ["create_note", false, false],
      ["delete_note", false, true],
      ["get_note", true, false],
      ["list_notes", true, false],
    ]);
    for (const tool of tools) expect(tool.description).toContain("customer account");
  });

  it("saves a note and reads it back", async () => {
    const note = await save(" Karachi Foods ", "Called Ali, wants a price list on Friday");
    expect(note).toMatchObject({ account: "Karachi Foods", kind: "call" });
    const read = await callTool<Note>("get_note", { id: note.id });
    expect(read.structuredContent).toEqual(note);
    expect(read.content[0]?.text).toContain("price list on Friday");
  });

  it("lists newest first, filters by account and respects the limit", async () => {
    await save("Karachi Foods", "first");
    await new Promise((resolve) => setTimeout(resolve, 5));
    await save("Karachi Foods", "second");
    await save("Lahore Traders", "other account");

    const list = (args: Record<string, unknown>) =>
      callTool<{ notes: NoteSummary[]; hasMore: boolean }>("list_notes", args).then((r) => r.structuredContent!);
    const karachi = await list({ account: "karachi" });
    expect(karachi.notes.map((n) => n.preview)).toEqual(["second", "first"]);
    expect(karachi.hasMore).toBe(false);
    expect(await list({ limit: 1 })).toMatchObject({ hasMore: true, notes: [{ account: expect.any(String) }] });
    expect((await list({ account: "Nobody" })).notes).toEqual([]);
  });

  it("stores the longest allowed note, even with multi-byte characters", async () => {
    // KV rejects metadata over 1,024 bytes, so this proves our limits keep us under it.
    const note = await save("\u20ac".repeat(80), "\u20ac".repeat(2000));
    expect(note.text).toHaveLength(2000);
  });

  it("deletes a note, then says it is gone and what to do next", async () => {
    const note = await save("Karachi Foods", "delete me");
    const deleted = await callTool<{ deleted: Note }>("delete_note", { id: note.id });
    expect(deleted.structuredContent?.deleted.id).toBe(note.id);
    const read = await callTool("get_note", { id: note.id });
    expect(read.isError).toBe(true);
    expect(read.content[0]?.text).toContain("list_notes");
  });

  it.each(["get_note", "delete_note"])("%s explains an unknown ID", async (tool) => {
    const result = await callTool(tool, { id: MISSING_ID });
    expect(result.isError).toBe(true);
    expect(result.content[0]?.text).toContain("Use list_notes");
  });

  it.each([
    ["get_note", { id: "Karachi Foods" }, "Use list_notes"],
    ["create_note", { account: "Karachi Foods", text: "  " }, "text"],
    ["create_note", { text: "no account" }, "account"],
    ["create_note", { account: "A", text: "x", kind: "lunch" }, "meeting"],
    ["list_notes", { limit: 500 }, "limit"],
  ])("rejects bad input to %s: %j", async (tool, args, hint) => {
    const result = await callTool(tool, args);
    expect(result.isError).toBe(true);
    expect(result.content[0]?.text).toContain(hint);
  });

  it("keeps 20 concurrent create_note calls apart", async () => {
    const texts = Array.from({ length: 20 }, (_, i) => `note ${i}`);
    const results = await Promise.all(texts.map((text, i) => callTool<Note>("create_note", { account: "A", text }, i)));
    expect(results.map((r) => r.structuredContent?.text)).toEqual(texts);
    expect(new Set(results.map((r) => r.structuredContent?.id)).size).toBe(20);
  });
});
