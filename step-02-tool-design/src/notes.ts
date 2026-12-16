import { env } from "cloudflare:workers";
import { z } from "zod";

// One Zod schema gives us the TypeScript type and the JSON Schema that the model sees.
export const NoteKind = z.enum(["call", "meeting", "email", "other"]);

export const NoteId = z
  .string()
  .regex(/^\d{13}-[0-9a-f]{8}$/, "Not a valid note ID. Use list_notes to find the note and copy its id exactly.");

export const NoteSummary = z.object({
  id: NoteId,
  account: z.string(),
  kind: NoteKind,
  preview: z.string().describe("The start of the note text"),
  createdAt: z.string().describe("ISO 8601 UTC timestamp"),
});

export const Note = NoteSummary.omit({ preview: true }).extend({ text: z.string() });

export type Note = z.infer<typeof Note>;
export type NoteSummary = z.infer<typeof NoteSummary>;

const PREFIX = "note:";
const PREVIEW_LENGTH = 60;

// KV lists keys in alphabetical order. Counting down from a big number puts the newest note first.
function newId(now: Date): string {
  const countdown = String(9_999_999_999_999 - now.getTime()).padStart(13, "0");
  return `${countdown}-${crypto.randomUUID().slice(0, 8)}`;
}

export async function createNote(input: Pick<Note, "account" | "kind" | "text">): Promise<Note> {
  const now = new Date();
  const note: Note = { id: newId(now), ...input, createdAt: now.toISOString() };
  const oneLine = note.text.replace(/\s+/g, " ");
  const preview = oneLine.length > PREVIEW_LENGTH ? `${oneLine.slice(0, PREVIEW_LENGTH)}…` : oneLine;
  // KV returns metadata with the key list, so list_notes needs no extra read for each note.
  // Metadata is limited to 1,024 bytes, which is why it holds a preview and not the full text.
  const metadata: NoteSummary = { id: note.id, account: note.account, kind: note.kind, preview, createdAt: note.createdAt };
  await env.NOTES.put(PREFIX + note.id, JSON.stringify(note), { metadata });
  return note;
}

export async function getNote(id: string): Promise<Note | null> {
  return env.NOTES.get<Note>(PREFIX + id, "json");
}

// One KV list call returns up to 1,000 keys, newest first. That is plenty for this step;
// business data moves to Postgres in step 5, where a database does the filtering.
export async function listNotes(account: string | undefined, limit: number) {
  const page = await env.NOTES.list<NoteSummary>({ prefix: PREFIX });
  const wanted = account?.toLowerCase();
  const matches = page.keys.flatMap(({ metadata }) =>
    metadata && (!wanted || metadata.account.toLowerCase().includes(wanted)) ? [metadata] : [],
  );
  return { notes: matches.slice(0, limit), hasMore: matches.length > limit || !page.list_complete };
}

// Returns the deleted note, or null if there was nothing to delete (KV itself doesn't say).
export async function deleteNote(id: string): Promise<Note | null> {
  const note = await getNote(id);
  if (note) await env.NOTES.delete(PREFIX + id);
  return note;
}
