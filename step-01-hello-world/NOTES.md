# Step 01: Hello World, my notes

**Live MCP URL:** https://learn-mcp-step-01.salmankhalid34.workers.dev/mcp (deployed 2026-12-15)

A remote MCP server on Cloudflare Workers with two tools. It has no login and no secrets.

| Tool | Input | Returns |
| --- | --- | --- |
| `greet` | `name` (required) | A friendly greeting |
| `get_time` | `timezone` (optional IANA name, UTC if left out) | The current date and time |

## Commands

Run these inside `step-01-hello-world/`:

| Command | What it does |
| --- | --- |
| `npm install` | Installs the packages |
| `npm run dev` | Runs the server locally |
| `npm run typecheck` | Generates the Workers types and checks the TypeScript |
| `npm test` | Runs the 5 tests in the Workers runtime |
| `npm run deploy` | Publishes to Cloudflare (run `npx wrangler login` once first) |

To try the tools by hand, keep `npm run dev` running, run `npx @modelcontextprotocol/inspector@2.19.0` in a second terminal, choose Streamable HTTP and enter the local URL ending in `/mcp`.

## Good to know

- `@modelcontextprotocol/server` is pinned to 2.4.0 because `agents` 0.36.2 requires exactly that version.
- `createServer()` runs for every request, so requests never share a server. A test sends 20 `greet` calls at once to check this.
- Opening the `/mcp` URL in a browser shows an error, because MCP clients send POST requests.

## Reflection

- What I learned: Cloudefare testing, wrangler, 
- What was hard and how I got past it: mCP Inspector connect & tool test, cloudfare subdomain settings. resolved by Search google/gemini
- What I will learn next on my own: read index.ts to learn code to create tools/function 
