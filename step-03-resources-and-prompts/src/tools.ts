import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { createNote, deleteNote, getNote, listNotes, Note, NoteId, NoteKind, NoteSummary } from "./notes.ts";

// A tool error the model can act on: it says what went wrong and what to do next.
function noteNotFound(id: string) {
  return {
    isError: true,
    content: [
      {
        type: "text" as const,
        text: `No note has the ID ${id}. It may have been deleted. Use list_notes to find the right ID. A note saved in the last minute may not be visible everywhere yet, so try again shortly.`,
      },
    ],
  };
}

// onNotesChanged runs after a note is created or deleted. Passing it in keeps the tools unaware of the handler.
export function registerNoteTools(server: McpServer, onNotesChanged: () => void): void {
  server.registerTool(
    "list_notes",
    {
      title: "List account notes",
      description:
        "List saved notes about customer accounts, newest first. Use it when the user asks what was written, said or agreed with a customer, or to find a note's ID. Returns a short preview of each note; use get_note for the full text. It filters by account name only and does not search inside the note text.",
      inputSchema: z.object({
        account: z
          .string()
          .trim()
          .min(1)
          .max(80)
          .optional()
          .describe("Customer account name or part of it, for example Karachi Foods. Leave it out for all accounts."),
        limit: z.number().int().min(1).max(50).default(20).describe("Most notes to return, 1 to 50"),
      }),
      outputSchema: z.object({
        notes: z.array(NoteSummary),
        hasMore: z.boolean().describe("True if there are more notes than were returned"),
      }),
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    },
    async ({ account, limit }) => {
      const result = await listNotes(account, limit);
      const where = account ? ` for "${account}"` : "";
      const lines = result.notes.map((n) => `- ${n.account} (${n.kind}, ${n.createdAt}): ${n.preview} [id: ${n.id}]`);
      const summary = lines.length === 0 ? `No notes found${where}.` : `${lines.length} note(s)${where}:\n${lines.join("\n")}`;
      const more = result.hasMore ? "\nThere are more notes. Filter by account or raise the limit to see them." : "";
      return { content: [{ type: "text", text: summary + more }], structuredContent: result };
    },
  );

  server.registerTool(
    "get_note",
    {
      title: "Read one account note",
      description:
        "Read the full text of one saved note about a customer account. Use it when the user wants the details of a note. It needs the note's ID; use list_notes if you only know the account name.",
      inputSchema: z.object({ id: NoteId.describe("Note ID, exactly as returned by list_notes or create_note") }),
      outputSchema: Note,
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    },
    async ({ id }) => {
      const note = await getNote(id);
      if (!note) return noteNotFound(id);
      return {
        content: [{ type: "text", text: `${note.account} (${note.kind}, ${note.createdAt}):\n${note.text}` }],
        structuredContent: note,
      };
    },
  );

  server.registerTool(
    "create_note",
    {
      title: "Save an account note",
      description:
        "Save a new note about a customer account. Use it when the user wants to write down, log or remember a call, meeting, email or other fact about a customer. It always adds a new note and cannot change an existing one.",
      inputSchema: z.object({
        account: z.string().trim().min(1).max(80).describe("Customer account (company) name, for example Karachi Foods"),
        text: z
          .string()
          .trim()
          .min(1)
          .max(2000)
          .describe("The note itself, for example: Called Ali, wants a price list on Friday"),
        kind: NoteKind.default("other").describe("What the note records. Use other if it is not a call, meeting or email."),
      }),
      outputSchema: Note,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    async (input) => {
      const note = await createNote(input);
      onNotesChanged();
      return {
        content: [{ type: "text", text: `Saved a ${note.kind} note for ${note.account} [id: ${note.id}].` }],
        structuredContent: note,
      };
    },
  );

  server.registerTool(
    "delete_note",
    {
      title: "Delete an account note",
      description:
        "Permanently delete one saved note about a customer account. Use it only when the user asks to delete or remove a note. It needs the note's ID from list_notes, and a deleted note cannot be restored.",
      inputSchema: z.object({ id: NoteId.describe("ID of the note to delete, exactly as returned by list_notes") }),
      outputSchema: z.object({ deleted: Note }),
      // destructiveHint lets the host ask the user to confirm before it runs this tool.
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    },
    async ({ id }) => {
      const deleted = await deleteNote(id);
      if (!deleted) return noteNotFound(id);
      onNotesChanged();
      return {
        content: [{ type: "text", text: `Deleted the ${deleted.kind} note for ${deleted.account} from ${deleted.createdAt}.` }],
        structuredContent: { deleted },
      };
    },
  );
}
