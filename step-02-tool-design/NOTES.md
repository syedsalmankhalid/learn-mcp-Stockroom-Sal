# Step 02 notes: Designing Good Tools

Live server: https://learn-mcp-step-02.salmankhalid34.workers.dev/mcp
Route: On my own
Hours: in class 2.5 · at home 0 · total 2.5

## What I built and how to run it
I built and how to run it:

- A notes server for Stockroom's sales reps with four tools: list, read, save and delete.
- Notes are stored in Workers KV, so they aren't lost when the server restarts.
- npm run dev runs it locally, npm test runs the tests, and npm run deploy puts it online.

## My decisions
- KV was decided instead of memory, because notes/data wont survive when server/worker goes down
- Why use only made-up notes for now? Testing tools. (There's no login until step 4.) 
- Why did I also test in the Inspector: I wanted to see the arguments that are to be passed, and test all tools beforelive deployment 

## Tool selection test

| # | What I typed | Tool I expected | Claude picked | ChatGPT picked |
| --- | --- | --- | --- | --- |
| 1 | Save the call with Ali | create_note | create_note | create_note |
| 2 | Save the meeting with Sara | create_note | create_note | create_note |
| 3 | What have we written so far? | list_notes | list_notes, then get_note | list_notes, then get_note |
| 4 | What exactly did Ali ask for? | get_note | get_note | get_note |
| 5 | Remove the Lahore Traders one | delete_note | delete_note | delete_note |

The bad and good tool comparison is in [TOOL-DESIGN.md](TOOL-DESIGN.md).

## Practice

Practice:

## Reflection

- What I learned:working with real tools
- What was hard, and how I got past it:connecting to dev server and live server
- What I will learn next on my own: deployment sequence
