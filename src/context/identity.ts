// The context layer: what a request says about the note it stands in, so AI can tell what the note is about. By
// default the note's title, the headings the request stands under and the note's tags; the folder and the other
// properties only when you turn them on (settings › AI context). Read from the note's own text when the request is
// sent; nothing else of the vault is looked at. No Obsidian, no editor here.
import type { NoteFacts } from "../tasks/types";
import type { NoteText } from "./request";

/** Which parts go along (settings.aiContext). */
export interface AboutOpts { title: boolean; headings: boolean; tags: boolean; folder: boolean; props: boolean }
export const ABOUT_DEFAULTS: AboutOpts = { title: true, headings: true, tags: true, folder: false, props: false };

/** What is said about a note (headings: the ones the request stands under, outermost first). */
export type About = NoteFacts;

/** The note's text by lines (CodeMirror's Text has these). */
export interface Lines extends NoteText { lineAt(pos: number): { number: number; text: string }; line(n: number): { text: string } }

/** Tags are read in the start and the end of a note (a long note is not read through for them on every key). */
const TAGS_HEAD = 20_000, TAGS_TAIL = 5_000;
/** Headings are looked for this many lines up at most. */
const HEADING_LINES = 5000;
const MAX_TAGS = 10, MAX_PROPS = 10, MAX_VALUE = 100, MAX_HEADING = 80;
const NOT_PROPS = new Set(["tags", "tag", "aliases", "alias", "cssclasses", "cssclass", "position"]);

/** The properties block at the top of a note: [where it ends, its lines] (null = none). */
function propsBlock(head: string): { end: number; lines: string[] } | null {
  if (!head.startsWith("---\n") && !head.startsWith("---\r\n")) return null;
  const close = /\r?\n---[ \t]*(\r?\n|$)/.exec(head);
  if (!close) return null;
  return { end: close.index + close[0].length, lines: head.slice(head.indexOf("\n") + 1, close.index).split(/\r?\n/) };
}

/** The first part of a note that is read for its properties block (a longer block is looked for in the whole note). */
const PROPS_HEAD = 5000;
function propsOf(doc: NoteText): { end: number; lines: string[] } | null {
  if (doc.sliceString(0, Math.min(doc.length, 3)) !== "---") return null; // nearly every note: decided from three characters
  const head = doc.sliceString(0, Math.min(doc.length, PROPS_HEAD));
  if (!head.startsWith("---\n") && !head.startsWith("---\r\n")) return null;
  return propsBlock(head) ?? (doc.length > PROPS_HEAD ? propsBlock(doc.sliceString(0)) : null);
}

/**
 * Where the note's own text begins: right after the properties block at its top (0 = it has none). Text that goes
 * along with a request is never read from before this place: properties only go along through aboutNote, and only
 * the ones the settings allow.
 */
export function bodyStart(doc: NoteText): number { return propsOf(doc)?.end ?? 0; }

/** key → values of a simple properties block (lists written either way: "[a, b]", "a, b" or "- a" lines). */
function readProps(lines: string[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  let key = "";
  for (const line of lines) {
    const item = /^\s+-\s+(.*)$/.exec(line);
    if (item && key) { out.get(key)?.push(unquote(item[1])); continue; }
    const kv = /^([^\s:#][^:]*):\s*(.*)$/.exec(line);
    if (!kv) continue;
    key = kv[1].trim();
    const v = kv[2].trim();
    out.set(key, !v ? [] : v.startsWith("[") && v.endsWith("]") ? v.slice(1, -1).split(",").map(unquote).filter(Boolean) : [unquote(v)]);
  }
  return out;
}
const unquote = (v: string) => v.trim().replace(/^(["'])(.*)\1$/, "$2").trim();

/**
 * The headings `at` stands under, outermost first: read upwards from it line by line (code blocks skipped), so the
 * work is as long as the way up to the top heading, not the note. Stops at `top` (the end of the properties block).
 */
export function headingsAt(doc: Lines, at: number, top = 0): string[] {
  const out: string[] = [];
  let level = 7, fence = "";
  for (let n = doc.lineAt(at).number - 1, seen = 0; n >= 1 && seen < HEADING_LINES && level > 1; n--, seen++) {
    const line = doc.line(n) as { text: string; from?: number };
    if (line.from !== undefined && line.from < top) break;
    const text = line.text, f = /^\s*(`{3,}|~{3,})/.exec(text);
    if (f) { if (!fence) fence = f[1][0]; else if (f[1][0] === fence) fence = ""; continue; }
    if (fence) continue;
    const h = /^(#{1,6})[ \t]+(.+?)[ \t#]*$/.exec(text);
    if (!h || h[1].length >= level) continue;
    level = h[1].length;
    out.unshift(h[2].slice(0, MAX_HEADING));
  }
  return out;
}

/** Tags written in the note's text (#tag, not a heading, not inside code). */
function inlineTags(text: string): string[] {
  const out: string[] = [];
  let fence = "";
  for (const line of text.split("\n")) {
    const f = /^\s*(`{3,}|~{3,})/.exec(line);
    if (f) { if (!fence) fence = f[1][0]; else if (f[1][0] === fence) fence = ""; continue; }
    if (fence) continue;
    for (const m of line.replace(/`[^`]*`/g, "").matchAll(/(?:^|\s)#([\p{L}\p{N}_/-]+)/gu)) if (/[^\d]/.test(m[1])) out.push(m[1]);
  }
  return out;
}

/** Everything that could be said about the note of a request at `at`; what really goes along is chosen by aboutFor. */
export function aboutAll(path: string, doc: Lines, at: number): About {
  const slash = path.lastIndexOf("/"), file = path.slice(slash + 1), block = propsOf(doc), body = block?.end ?? 0;
  const props = block ? readProps(block.lines) : new Map<string, string[]>();
  const about: About = { title: file.replace(/\.md$/i, ""), headings: at > body ? headingsAt(doc, at, body) : [], tags: [], folder: slash > 0 ? path.slice(0, slash) : "", props: [] };
  const read = doc.length - body <= TAGS_HEAD + TAGS_TAIL ? doc.sliceString(body) : doc.sliceString(body, body + TAGS_HEAD) + "\n" + doc.sliceString(doc.length - TAGS_TAIL);
  const all = [...(props.get("tags") ?? props.get("tag") ?? []).flatMap(v => v.split(/[\s,]+/)), ...inlineTags(read)];
  about.tags = [...new Set(all.map(t => t.replace(/^#/, "")).filter(Boolean))].slice(0, MAX_TAGS);
  for (const [k, v] of props) if (!NOT_PROPS.has(k.toLowerCase()) && about.props.length < MAX_PROPS) about.props.push([k, v.join(", ").slice(0, MAX_VALUE)]);
  return about;
}

/** The parts of it the settings let go along (asked again right before a request is sent). */
export function aboutFor(a: About, o: AboutOpts): About {
  const title = o.title ? a.title : "";
  // A first heading that only repeats the title is said once
  const headings = !o.headings ? [] : title && a.headings[0]?.trim() === title.trim() ? a.headings.slice(1) : a.headings;
  return { title, headings, tags: o.tags ? a.tags : [], folder: o.folder ? a.folder : "", props: o.props ? a.props : [] };
}

/** What a request at `at` says about its note (path = where the note is in the vault). */
export const aboutNote = (path: string, doc: Lines, at: number, o: AboutOpts): About => aboutFor(aboutAll(path, doc, at), o);

/** Nothing to say about the note. */
export const aboutEmpty = (a: About) => !a.title && !a.headings.length && !a.tags.length && !a.folder && !a.props.length;

/** The lines AI gets about the note (empty when nothing goes along). */
export function aboutText(a: About): string {
  if (aboutEmpty(a)) return "";
  const parts = [
    a.title && `title "${a.title}"`,
    a.headings.length && `under the heading ${a.headings.map(h => `"${h}"`).join(" › ")}`,
    a.tags.length && `tags ${a.tags.map(t => "#" + t).join(" ")}`,
    a.folder && `in the folder "${a.folder}"`,
    a.props.length && `properties: ${a.props.map(([k, v]) => `${k}: ${v}`).join("; ")}`,
  ].filter(Boolean);
  return `About the note (to tell its subject and level; do not repeat it): ${parts.join(", ")}.`;
}
