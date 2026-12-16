# Bad tool, good tool

Both tools save a note. [`do_stuff`](examples/bad-tool.ts) is bad on purpose and is never registered on the server. [`create_note`](src/tools.ts) is the real one.

A rep says: "I just called Ali at Karachi Foods, he wants a price list on Friday. Remember that."

| Part | `do_stuff` (bad) | `create_note` (good) | Why it matters |
| --- | --- | --- | --- |
| Name | Says nothing | Says the action and the thing | Some clients search tools by the user's words. "Note" can match; "stuff" won't. |
| Description | None | Says what it does, when to use it and what it can't do | The model reads it to choose between tools. |
| Inputs | `data`, any string | `account`, `text` and `kind`, each described | The model knows to separate "Karachi Foods" from the message. |
| Limits | None, so an empty note is accepted | Required fields, length limits and a fixed list of kinds | A bad call fails early, with a message the model can use to fix it. |
| Result | `ok` | The saved note with its ID, as text and as structured data | The model can read or delete that note in its next call. |
| Annotations | None | Not read-only, not destructive | The host can decide when to ask the user to confirm. |

With `do_stuff`, the model may never pick the tool. If it does, the account name is lost inside `data`, so nobody can list the notes for Karachi Foods later.
