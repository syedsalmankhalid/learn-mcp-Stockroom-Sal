import { ResourceNotFoundError, ResourceTemplate, type McpServer } from "@modelcontextprotocol/server";
import { getNote, listNotes, NoteId } from "./notes.ts";

// The SDK's list callback can't page, so we offer only the newest notes to pick from.
// Older notes can still be read by their note://{id} address, and found with list_notes.
const MAX_LISTED = 100;

export function registerNoteResources(server: McpServer): void {
  server.registerResource(
    "note",
    // One template covers every note, so we never have to register notes one by one.
    new ResourceTemplate("note://{id}", {
      list: async () => {
        const { notes } = await listNotes(undefined, MAX_LISTED);
        return {
          resources: notes.map((note) => {
            // People choose from this list, so the label says what the note is rather than showing its ID.
            // Some apps show the title and some the name. Without a title, each note would get the template's.
            const label = `${note.account} (${note.kind}, ${note.createdAt.slice(0, 10)})`;
            return { uri: `note://${note.id}`, name: label, title: label, description: note.preview, mimeType: "text/plain" };
          }),
        };
      },
    }),
    {
      title: "Account note",
      description: "The full text of one saved note about a customer account.",
      mimeType: "text/plain",
    },
    async (uri, { id }) => {
      // The address comes from outside, so check it like any other input before touching storage.
      const parsed = NoteId.safeParse(id);
      const note = parsed.success ? await getNote(parsed.data) : null;
      if (!note) throw new ResourceNotFoundError(uri.href);
      return { contents: [{ uri: uri.href, mimeType: "text/plain", text: note.text }] };
    },
  );
}
