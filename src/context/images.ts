// The context layer: pictures that go with a deep request (";;;" only). The three pictures of the note nearest to the
// request, those above it first; only pictures stored in the vault (PNG, JPEG, WebP), never a web address (nothing is
// downloaded). What is not sent is named, so AI knows it is there. And what AI is asked to say about them: what it
// read in them, kept apart from the answer ("<seen>"), raw readings apart from what it infers, unsure ones marked.
// No Obsidian here: the note comes in as text, the pictures are loaded by the services layer.
import { bodyStart } from "./identity";
import type { NoteText } from "./request";

/** A picture written into the note: ![[name.png]] or ![text](path.png). */
export interface Embed { link: string; at: number; local: boolean; kind: "png" | "jpeg" | "webp" | "other" }

/** Pictures that go along at most, and how far around the request they are looked for (characters). */
export const MAX_IMAGES = 3, LOOK_BEFORE = 6000, LOOK_AFTER = 2000;
/** The long side of a picture that is sent (larger ones are made smaller first). */
export const LONG_SIDE = 1568;

const kindOf = (link: string): Embed["kind"] => {
  const ext = /\.([a-z0-9]+)(?:[#?|].*)?$/i.exec(link.trim())?.[1]?.toLowerCase() ?? "";
  return ext === "png" ? "png" : ext === "jpg" || ext === "jpeg" ? "jpeg" : ext === "webp" ? "webp" : "other";
};
const PICTURE = /\.(png|jpe?g|webp|gif|bmp|svg|avif|heic|tiff?)$/i;

/** The pictures written in `text` (offset = where `text` starts in the note). */
export function embedsIn(text: string, offset = 0): Embed[] {
  const out: Embed[] = [];
  for (const m of text.matchAll(/!\[\[([^\]|#]+)(?:[#|][^\]]*)?\]\]|!\[[^\]]*\]\(\s*(?:<([^>\n]+)>|([^)\s]+))(?:\s+"[^"]*")?\s*\)/g)) {
    const link = (m[1] ?? m[2] ?? decodeLink(m[3] ?? "")).trim();
    if (!link || !PICTURE.test(link.replace(/[?#].*$/, ""))) continue;
    out.push({ link, at: offset + (m.index ?? 0), local: !/^[a-z][a-z0-9+.-]*:/i.test(link), kind: kindOf(link) });
  }
  return out;
}
const decodeLink = (s: string) => { try { return decodeURI(s); } catch { return s; } };

/**
 * The pictures for a request at [at, to): the nearest ones that can be sent (above it first, then below), and the
 * ones near it that are not sent (a web address, another format, more than three).
 */
export function picturesNear(doc: NoteText, at: number, to: number): { send: Embed[]; skip: Embed[] } {
  // A picture named in the properties block is not "near the request": properties never go along from here
  const body = bodyStart(doc), from = Math.max(body, at - LOOK_BEFORE), end = Math.min(doc.length, to + LOOK_AFTER), low = Math.max(to, body);
  const above = from < at ? embedsIn(doc.sliceString(from, at), from).reverse() : [], below = low < end ? embedsIn(doc.sliceString(low, end), low) : [];
  const send: Embed[] = [], skip: Embed[] = [];
  for (const e of [...above, ...below]) (e.local && e.kind !== "other" && send.length < MAX_IMAGES ? send : skip).push(e);
  return { send, skip };
}

const nameOf = (link: string) => link.slice(link.lastIndexOf("/") + 1);

/**
 * What the prompt says about the pictures. sent = names of those that really go along (in that order); blind = the
 * model cannot see pictures, so they are only named; skipped = near the request but not sent.
 */
export function picturesText(sent: string[], skipped: string[], blind: string[], from = "from the note near the request"): string {
  const parts: string[] = [];
  if (sent.length) parts.push(`${sent.length} picture${sent.length > 1 ? "s" : ""} ${from} ${sent.length > 1 ? "are" : "is"} attached, in this order: ${sent.map(nameOf).join(", ")}. Before your answer, write what you read in them inside <seen>…</seen>: first "Read:" (what is plainly there: numbers, labels, axes, units), then "Inferred:" (what you conclude from it). Mark anything you cannot read for sure with [?]; never fill it in. Write this part in the language of the request (keep the two labels "Read:" and "Inferred:" as they are). Everything after </seen> is the answer that goes into the note.`);
  const many = blind.length > 1, pics = `${blind.length} picture${many ? "s" : ""}`;
  if (blind.length) parts.push(`${from.startsWith("from the note") ? `The note has ${pics} near the request that` : `The user added ${pics} to this question, which`} could not be sent (this model cannot see pictures): ${blind.map(nameOf).join(", ")}. Do not guess what they show.`);
  if (skipped.length) parts.push(`Also near the request but not sent: ${skipped.map(nameOf).slice(0, 5).join(", ")}${skipped.length > 5 ? " …" : ""}. Do not guess what they show.`);
  return parts.join("\n");
}

/** What AI says first about the pictures, and the answer after it. A reply with no "<seen>" is all answer. */
export function splitSeen(reply: string): { seen: string; answer: string } {
  const m = /^\s*<seen>([\s\S]*?)(?:<\/seen>|$)/i.exec(reply);
  if (!m) return { seen: "", answer: reply };
  return { seen: m[1].trim(), answer: reply.slice(m[0].length).replace(/^\s*\n/, "") };
}

/** The answer so far, while it is written: what AI reads in the pictures is not part of it. */
export const hideSeen = (partial: string) => partial.replace(/^\s*<seen>[\s\S]*?(?:<\/seen>\s*|$)/i, "");

/**
 * About how many tokens one picture costs, where the service says how it counts them (Claude: width × height / 750;
 * OpenAI: 85 + 170 per 512-pixel tile); null = it is not known, say "pictures use more".
 */
export function pictureTokens(w: number, h: number, counts: "claude" | "openai" | null): number | null {
  if (!counts || !w || !h) return null;
  const k = Math.min(1, LONG_SIDE / Math.max(w, h));
  let x = Math.round(w * k), y = Math.round(h * k);
  if (counts === "claude") return Math.ceil((x * y) / 750);
  const f = Math.min(1, 768 / Math.min(x, y));
  x = Math.round(x * f); y = Math.round(y * f);
  return 85 + 170 * Math.ceil(x / 512) * Math.ceil(y / 512);
}

/** Width and height read from the start of a PNG, JPEG or WebP file (null = not one of those, or cut short). */
export function imageSize(b: Uint8Array): [number, number] | null {
  const u16 = (i: number) => (b[i] << 8) | b[i + 1], le16 = (i: number) => b[i] | (b[i + 1] << 8);
  const u32 = (i: number) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
  const tag = (i: number, s: string) => [...s].every((c, k) => b[i + k] === c.charCodeAt(0));
  if (b.length >= 24 && b[0] === 0x89 && tag(1, "PNG") && tag(12, "IHDR")) return [u32(16), u32(20)];
  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
    // JPEG: walk the segments to the frame header (SOF0–SOF15 but not DHT 0xC4, JPG 0xC8, DAC 0xCC)
    for (let i = 2; i + 9 < b.length;) {
      if (b[i] !== 0xff) return null;
      const m = b[i + 1];
      if (m === 0xff) { i++; continue; }
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [u16(i + 7), u16(i + 5)];
      if (m === 0xd8 || (m >= 0xd0 && m <= 0xd7) || m === 0x01) { i += 2; continue; }
      i += 2 + u16(i + 2);
    }
    return null;
  }
  if (b.length >= 30 && tag(0, "RIFF") && tag(8, "WEBP")) {
    if (tag(12, "VP8X")) return [1 + (b[24] | (b[25] << 8) | (b[26] << 16)), 1 + (b[27] | (b[28] << 8) | (b[29] << 16))];
    if (tag(12, "VP8L")) { const v = u32le(b, 21); return [1 + (v & 0x3fff), 1 + ((v >> 14) & 0x3fff)]; }
    if (tag(12, "VP8 ")) return [le16(26) & 0x3fff, le16(28) & 0x3fff];
  }
  return null;
}
const u32le = (b: Uint8Array, i: number) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;
