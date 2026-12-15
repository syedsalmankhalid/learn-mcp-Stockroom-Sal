import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

const PROTOCOL_VERSION = "2026-07-28";

interface ToolResult {
  content: { type: string; text: string }[];
  structuredContent?: Record<string, string>;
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

const callTool = (id: number, name: string, args: Record<string, unknown>) =>
  rpc<ToolResult>(id, "tools/call", { name, arguments: args });

describe("learn-mcp-step-01", () => {
  it("lists both tools", async () => {
    const { tools } = await rpc<{ tools: { name: string }[] }>(1, "tools/list");
    expect(tools.map((tool) => tool.name).sort()).toEqual(["get_time", "greet"]);
  });

  it("rejects an empty name", async () => {
    const result = await callTool(1, "greet", { name: "  " });
    expect(result.isError).toBe(true);
  });

  it("returns the time in a timezone, and UTC by default", async () => {
    const karachi = await callTool(1, "get_time", { timezone: "Asia/Karachi" });
    expect(karachi.structuredContent?.timezone).toBe("Asia/Karachi");
    const fallback = await callTool(2, "get_time", {});
    expect(fallback.structuredContent?.timezone).toBe("UTC");
  });

  it("explains how to fix an unknown timezone", async () => {
    const result = await callTool(1, "get_time", { timezone: "Mars/Base" });
    expect(result.isError).toBe(true);
    expect(result.content[0]?.text).toContain("Asia/Karachi");
  });

  it("keeps 20 concurrent greet calls apart", async () => {
    const names = Array.from({ length: 20 }, (_, i) => `Person-${i}`);
    const results = await Promise.all(names.map((name, i) => callTool(i, "greet", { name })));
    results.forEach((result, i) => {
      expect(result.structuredContent?.greeting).toBe(`Hello, ${names[i]}! Welcome to Stockroom.`);
    });
  });
});
