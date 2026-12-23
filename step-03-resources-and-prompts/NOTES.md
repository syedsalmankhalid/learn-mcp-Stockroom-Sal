# Step 03 notes: Resources and Prompts

Live server: https://learn-mcp-step-03.salmankhalid34.workers.dev/mcp
Route: On my own
Hours: in class 6 · at home 10 · total 16

## What I built and how to run it

I extended my step 02 notes server, deployed as the Worker `learn-mcp-step-03`, so the same notes in Workers KV can now be reached all three MCP ways:

- **Tools (4):** `list_notes`, `get_note`, `create_note` and `delete_note`, the same as in step 02.
- **Resource:** each note is listed as `note://{id}`, with the note's text as its content, so a person can attach a note to the chat themselves. Creating or deleting a note sends `notifications/resources/list_changed`.
- **Prompt:** `summarize_notes` ("Summarize this week's notes"), with an optional `tag` argument for one kind of note (call, meeting, email or other). Its messages tell the model to use the notes tools to summarize the last 7 days, grouped by account.

Claude wrote the code from the step's prompts. I reviewed the plan and the code, deployed the server, and connected it to Claude and ChatGPT. I checked the tools in both apps, and the resources and the prompt in the MCP Inspector. The typecheck passes and all 19 tests pass.

- `npm run dev` runs it locally, `npm test` runs the tests, and `npm run deploy` puts it online.

## My decisions
A tag describes a note's kind (or type), because it acts as a reusable classification label.

I think "category" or "kind" would be a better name than "tag" for the prompt's argument, because "tag" makes me think of Git tags in my GitHub repo. I kept `tag` because the step asks for that name, and the notes themselves already store it as `kind`.

I decided to use MCP skills instead of prompts in future. I learned that prompts are rarely used, because client apps barely support them and they need the user to pick them by hand, whereas skills are model-triggered instruction packages that teach the AI how to handle a workflow.

I tried many times, but the notes (resources) and the prompt didn't appear in Claude when I clicked + and hovered over the step-03 server. So I decided to use the MCP Inspector to check that the tools, resources and prompts are listed.

## Tool, resource or prompt?

| App | What works | What I observed |
| --- | --- | --- |
| Claude (Desktop) | Tools only | No notes (resources) or prompt appeared in the menu, even after reconnecting. |
| ChatGPT | Tools only | Only tools are visible; resources and prompts do not show up. |
| MCP Inspector | Tools, resources and prompts | Both resources (`note://{id}`) and the prompt (`summarize_notes`) work alongside the tools. |

| Feature | It is a | Why |
| ---     | ---     | --- |
| `list_notes`      | Tool | The model needs it to find notes when it answers a question. |
| `get_note`        | Tool | The model decides when it needs a note's full text. |
| `create_note`     | Tool | It changes data, and a resource is read-only. |
| `delete_note`     | Tool | It destroys data, so the app can ask the user to confirm first. |
| `note://{id}`     | Resource | A rep attaches a chosen note to the chat themselves. |
| `summarize_notes` | Prompt | A manager picks it to start the same weekly task each time. |

Nothing should move now. `get_note` and `note://{id}` return the same note on purpose: the model uses the first, people use the second, and not every app shows resources. `summarize_notes` is the one to revisit, as a skill in step 10.

## Why MCP prompts are rarely used, and how a skill differs

Prompts are still in the MCP spec, but few servers offer them. A person has to know the prompt exists and pick it, and apps show prompts in different ways or not at all.

MCP prompts are rarely used because client apps barely support them and they require manual user selection, whereas Skills are agent/model-triggered instruction packages that automatically teach the AI how to handle a workflow.

| | Prompt (this step) | Skill over MCP (step 10) |
| --- | --- | --- |
| Who picks it | The user, from a menu | Usually the model, when the task fits its description |
| When it loads | When the user runs it | Its short description first, the full instructions only when needed |
| Across apps | Depends on each app having a prompt menu | Needs no menu, because the model reads it. Support is still rolling out |

## The "list changed" message

Creating or deleting a note sends `notifications/resources/list_changed`, so an app knows to fetch the list again.

It reaches only apps that hold a `subscriptions/listen` stream open on the same running copy of the server, because the handler keeps its list of listeners in memory. Cloudflare can run many copies, so a listener on another copy misses the message. That is fine here: the message is only a hint, the notes are safe in KV, and an app gets the right list whenever it asks (KV can take up to a minute to catch up).

To watch it arrive, run `npm run dev`, then use two Git Bash windows. Change the port if `npm run dev` shows a different one. In both windows, first paste:

```bash
URL=http://localhost:5173/mcp
META='"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientInfo":{"name":"curl","version":"1.0.0"},"io.modelcontextprotocol/clientCapabilities":{}}'
HEAD=(-H "content-type: application/json" -H "accept: application/json, text/event-stream" -H "mcp-protocol-version: 2026-07-28")
```

Window 1 listens, and stays open until you press Ctrl+C:

```bash
curl -N "$URL" "${HEAD[@]}" -H "mcp-method: subscriptions/listen" -d '{"jsonrpc":"2.0","id":1,"method":"subscriptions/listen","params":{"notifications":{"resourcesListChanged":true},'"$META"'}}'
```

Window 2 creates a note:

```bash
curl "$URL" "${HEAD[@]}" -H "mcp-method: tools/call" -H "mcp-name: create_note" -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"create_note","arguments":{"account":"Karachi Foods","text":"Made-up test note"},'"$META"'}}'
```

Window 1 then shows `notifications/resources/list_changed`.

## How Claude and ChatGPT show resources and prompts

Tested between 2026-12-17 and 2026-12-23.

| Client | Attach a note | Run `summarize_notes` |
| --- | --- | --- |
| Claude (claude.ai) | At first, not shown in the + menu, even after removing and re-adding the connector. The server's logs show Claude asked for the list only once, before any notes were saved. Later, the Chat tab offered the notes as files to attach. | At first, not shown. The logs show Claude fetched the prompt but didn't display it, which others report too ([claude-ai-mcp issue 333](https://github.com/anthropics/claude-ai-mcp/issues/333)). Later, it appeared under the + button. |
| ChatGPT (Plugins) | Not offered. The logs show ChatGPT asked only for the tools. | Not offered. The tools work. |
| MCP Inspector | Works: Resources lists the notes and the `note://{id}` template. | Works: Prompts runs `summarize_notes`. |

## Screenshots

- `claude.png` and `chatgpt.png`: the notes tools working in Claude and ChatGPT.
- `mcpInspector_Resource.png`: a note opened as the resource `note://8202484503307-f18f1ffa` in the MCP Inspector.
- `mcpInspector_Prompt.png`: `summarize_notes` run in the MCP Inspector, with its message.
- `mcpInspector_resources.png`: the Resources tab, listing the notes and the `note://{id}` template.
- `mcpInspector_tools.png`: the Tools tab, with the four tools.

## Practice

I did the practice questions with Claude. I also practised in the MCP Inspector: adding notes, getting a note by its ID, listing prompts and calling tools.

## Reflection

- What I learned: Before this step I only knew about tools. Now I also know resources and prompts, and who picks each one.
- What was hard, and how I got past it: Claude didn't show my notes or my prompt at first, so I used the MCP Inspector to find the resources and the prompt and check that my server was right. Later, Claude's Chat tab offered the notes as files and showed the prompt under the + button.
- What I will learn next on my own: Skills, which seem better than prompts. A prompt is quick to define, but Claude only partly shows prompts and ChatGPT doesn't show them at all.
