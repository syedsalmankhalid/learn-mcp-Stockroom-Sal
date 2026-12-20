import { createExecutionContext } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import worker from "../src/index.ts";
import type { Note, NoteSummary } from "../src/notes.ts";

const PROTOCOL_VERSION = "2026-07-28";

interface ToolResult<T = unknown> {
  content: { type: string; text: string }[];
  structuredContent?: T;
  isError?: boolean;
}

// Builds one JSON-RPC request to /mcp, the way an MCP client does.
function request(id: number, method: string, params: Record<string, unknown> = {}): Request<unknown, IncomingRequestCfProperties> {
  const headers: Record<string, string> = {
    // A real HTTP client sets Host itself. The handler checks it, so the test supplies it.
    host: "localhost",
    "content-type": "application/json",
    accept: "application/json, text/event-stream",
    "mcp-protocol-version": PROTOCOL_VERSION,
    "mcp-method": method,
  };
  // The spec copies the tool or prompt name, or the resource address, into a header.
  const target = params.name ?? params.uri;
  if (typeof target === "string") headers["mcp-name"] = target;

  return new Request("http://localhost/mcp", {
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
}

interface Reply<T> {
  id: number;
  result?: T;
  error?: { code: number; message: string };
}

async function send<T>(id: number, method: string, params?: Record<string, unknown>): Promise<Reply<T>> {
  const text = await (await exports.default.fetch(request(id, method, params))).text();
  // The server may answer with plain JSON or with a one-message event stream.
  const json = text.startsWith("{") ? text : (text.match(/^data: (\{.*)$/m)?.[1] ?? "");
  const message = JSON.parse(json) as Reply<T>;
  expect(message.id).toBe(id);
  return message;
}

async function rpc<T>(id: number, method: string, params?: Record<string, unknown>): Promise<T> {
  const { result, error } = await send<T>(id, method, params);
  if (!result) throw new Error(`${method} failed: ${JSON.stringify(error)}`);
  return result;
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

describe("learn-mcp-step-03", () => {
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

  it("offers each note as a resource and returns its text", async () => {
    const note = await save("Karachi Foods", "Called Ali, wants a price list on Friday");
    const { resourceTemplates } = await rpc<{ resourceTemplates: { uriTemplate: string }[] }>(1, "resources/templates/list");
    expect(resourceTemplates.map((t) => t.uriTemplate)).toEqual(["note://{id}"]);

    const uri = `note://${note.id}`;
    const { resources } = await rpc<{ resources: { uri: string; name: string }[] }>(2, "resources/list");
    const label = expect.stringContaining("Karachi Foods (call");
    expect(resources).toMatchObject([{ uri, name: label, title: label }]);

    const { contents } = await rpc<{ contents: unknown[] }>(3, "resources/read", { uri });
    expect(contents).toEqual([{ uri, mimeType: "text/plain", text: note.text }]);
  });

  it("stops offering a note as a resource once it is deleted", async () => {
    const note = await save("Karachi Foods", "delete me");
    await callTool("delete_note", { id: note.id });
    expect(await rpc(1, "resources/list")).toMatchObject({ resources: [] });
    expect((await send(2, "resources/read", { uri: `note://${note.id}` })).error?.message).toContain(note.id);
  });

  it.each([`note://${MISSING_ID}`, "note://karachi-foods"])("refuses to read %s", async (uri) => {
    const { result, error } = await send(1, "resources/read", { uri });
    expect(result).toBeUndefined();
    expect(error?.code).toBe(-32602);
  });

  it("offers one prompt, with an optional tag that matches the note kinds", async () => {
    const { prompts } = await rpc<{ prompts: { name: string; arguments: unknown[] }[] }>(1, "prompts/list");
    expect(prompts).toMatchObject([{ name: "summarize_notes", arguments: [{ name: "tag", required: false }] }]);

    const getText = async (args: Record<string, string>) => {
      const params = { name: "summarize_notes", arguments: args };
      const { messages } = await rpc<{ messages: { content: { text: string } }[] }>(2, "prompts/get", params);
      return messages[0]!.content.text;
    };
    const all = await getText({});
    for (const word of ["list_notes", "get_note", "note://", "7 days"]) expect(all).toContain(word);
    expect(all).not.toContain("kind is");
    expect(await getText({ tag: "meeting" })).toContain('kind is "meeting"');

    const bad = await send(3, "prompts/get", { name: "summarize_notes", arguments: { tag: "lunch" } });
    expect(bad.error?.code).toBe(-32602);
  });

  it("tells a listening client when a note is created or deleted", async () => {
    // Workers stops one request from writing to another's stream inside a test, so this test calls the
    // server directly and everything runs as one request. Two real connections work: see NOTES.md.
    const call = (id: number, method: string, params: Record<string, unknown>) =>
      worker.fetch(request(id, method, params), env, createExecutionContext());

    const stream = await call(99, "subscriptions/listen", { notifications: { resourcesListChanged: true } });
    const reader = stream.body!.getReader();
    const decoder = new TextDecoder();
    const nextMessage = async () => decoder.decode((await reader.read()).value);
    expect(await nextMessage()).toContain("notifications/subscriptions/acknowledged");

    const created = await call(1, "tools/call", { name: "create_note", arguments: { account: "Karachi Foods", text: "hello" } });
    const id = (await created.text()).match(/\d{13}-[0-9a-f]{8}/)![0];
    expect(await nextMessage()).toContain("notifications/resources/list_changed");

    await (await call(2, "tools/call", { name: "delete_note", arguments: { id } })).text();
    expect(await nextMessage()).toContain("notifications/resources/list_changed");
    await reader.cancel();
  });
});
