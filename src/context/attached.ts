// Notes and text files put on one follow-up in a discussion box (user, 12-18): they go with that one question only,
// never into the note, and are cleared after it. Only plain text: Markdown notes and .txt files. PDF and Word are not
// read yet. A note's properties block never goes; a long one goes cut to its first ATTACH_CHARS characters.
import { bodyStart } from "./identity";

/** One note or text file put on a question: its name, the text that goes (already cut), and the vault path if any. */
export interface Attached { name: string; text: string; path?: string; cut?: boolean }

/** At most this many notes and text files on one question (pictures are counted on their own). */
export const ATTACH_MAX = 3;
/** A longer one goes cut to its first this many characters. */
export const ATTACH_CHARS = 4000;

/** What kind of file a name is: one that can go along as text, a picture, or one that cannot go yet. */
export function fileKind(name: string, mime = ""): "text" | "picture" | "no" {
  const ext = /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() ?? "";
  if (/^image\/(png|jpeg|webp)$/.test(mime) || ["png", "jpg", "jpeg", "webp"].includes(ext)) return "picture";
  if (ext === "md" || ext === "markdown" || ext === "txt" || (!ext && mime.startsWith("text/"))) return "text";
  return "no";
}

/** The text of a note or file as it goes: without its properties block, cut when long. */
export function attachText(name: string, raw: string, path?: string, max = ATTACH_CHARS): Attached {
  const doc = { length: raw.length, sliceString: (a: number, b?: number) => raw.slice(a, b) };
  const body = raw.slice(bodyStart(doc)).replace(/\r\n?/g, "\n").trim(), cut = body.length > max;
  return { name: name.replace(/\.(md|markdown|txt)$/i, ""), text: cut ? body.slice(0, max) : body, ...(path ? { path } : {}), ...(cut ? { cut } : {}) };
}

/** About how many tokens a text has, for how much of it goes along (never shown as a cost: tokensTaken) (a Chinese character about one, other text about four characters each). */
export function aboutTokens(text: string): number {
  let wide = 0;
  for (const ch of text) if (ch.charCodeAt(0) > 0x2e7f) wide++;
  return Math.ceil(wide + (text.length - wide) / 4);
}

/**
 * What a text really takes, for every cost that is shown before you click. Compared with 260 real requests of Claude
 * (12-28): printed text of a PDF takes one token for 2.4 characters, not four; so counted, half of them came out within 5%.
 */
export function tokensTaken(text: string): number {
  let wide = 0;
  for (const ch of text) if (ch.charCodeAt(0) > 0x2e7f) wide++;
  return Math.ceil(wide + (text.length - wide) / 2.4);
}

/** "≈350" / "≈1.2k": the cost said on a card. */
export const tokensWord = (n: number) => "≈" + (n >= 1000 ? (Math.round(n / 100) / 10).toString() + "k" : String(n));

/** The files as they go to AI, after the rest of the prompt. */
export function attachedBlock(files: readonly Attached[] | undefined): string {
  if (!files?.length) return "";
  const one = (f: Attached) => `<file name="${f.name.replace(/"/g, "'")}"${f.cut ? ` cut="first ${ATTACH_CHARS} characters"` : ""}>\n${f.text.replace(/<\/file>/gi, "</ file>")}\n</file>`;
  return `\n\nFiles the user put on this question (read them as far as the question needs; they are not the note itself):\n${files.map(one).join("\n")}`;
}
