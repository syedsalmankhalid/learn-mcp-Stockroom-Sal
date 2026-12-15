# Key idea: An MCP server gives AI apps tools they can call.

When you ask Claude to "greet Ali", Claude reads your server's tool list, picks greet, and sends a request to your /mcp URL. Your server runs the code and sends the answer back. Because the server is on the internet, both Claude and ChatGPT can reach it, which is the proof Stockroom wants.



# Plan (all inside step-01-hello-world/)

1. Set up the project. I create package.json, tsconfig.json, wrangler.jsonc (the Worker is named learn-mcp-step-01) and src/index.ts. I will use MCP server package 2.4.0, not the newer 2.5.0, because Cloudflare's agents package asks for exactly that version.

2. Add two tools. greet needs a name. get_time takes an optional timezone, such as Asia/Karachi.

3. Test locally. We call both tools in the MCP Inspector, a test page for MCP servers. An automated test also sends 20 greetings at once and checks that no names get mixed up.

4. Deploy. I will ask for your approval first. You need a free Cloudflare account, so create one when convenient if you don't have it.

5. Connect. You add the URL in Claude and ChatGPT and take the two screenshots.

6. Finish. I draft NOTES.md, you write the reflection in your own words, then you commit and tag in GitHub Desktop.

This step has no login and no secrets, so anyone with the URL can call these two harmless tools. Login comes in step 04.

-------
Files to read (in step-01-hello-world/)

src/index.ts is the server with both tools. Start here.
test/server.test.ts holds the 5 tests.
wrangler.jsonc tells Cloudflare the Worker's name and which file to run.
package.json lists the packages and commands, and package-lock.json locks their versions.
tsconfig.json and vitest.config.ts are settings for type-checking and tests.
worker-configuration.d.ts is generated, so you don't need to read it.

Why we build a new server for each request: createServer() runs on every call, so each request gets its own McpServer. One shared server would be connected to many requests at once, so calls could fail or one person's reply could reach someone else. For Stockroom, that could mean one company seeing another's data.