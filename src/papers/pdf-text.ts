// The text of a PDF page, from the pieces PDF.js gives (0.5.5 整理资料). A page has no lines and no words of its own:
// pieces of text at places. They are joined as they were written; a small raised or lowered number after another number
// is kept apart from it (10³ must never read 103: a wrong number that would match its own quotation). Pure.

/** One piece as PDF.js gives it (getTextContent().items). */
export interface TextPiece { str?: string; transform?: readonly number[]; width?: number; hasEOL?: boolean }

/** Accents many PDFs keep apart from their letter, set over it: 「´」 and 「S」 are 「Ś」 on the page. */
const ACCENTS: Record<string, string> = { "´": "\u0301", "`": "\u0300", "ˆ": "\u0302", "^": "\u0302", "˜": "\u0303", "~": "\u0303", "¨": "\u0308", "¯": "\u0304", "˘": "\u0306", "˙": "\u0307", "˚": "\u030a", "˝": "\u030b", "ˇ": "\u030c", "˛": "\u0328", "¸": "\u0327" };
/** This accent and this letter as the one letter they are ("" = there is no such letter: a hat over a π stays as it is). */
function oneLetter(accent: string, letter: string): string {
  const over = ACCENTS[accent], both = over && /\p{L}/u.test(letter) ? ((letter === "ı" ? "i" : letter) + over).normalize("NFC") : "";
  return [...both].length === 1 ? both : "";
}
/** `out` ends with an accent and `next` begins with the letter under it (they stand over each other on the page): joined. */
function joined(out: string, next: string): string {
  const letter = oneLetter(out.slice(-1), next[0]), before = out.slice(0, -1);
  if (!letter) return "";
  // The gap before such an accent can pass for a space: "Jasi ´nska". No word begins with one of these letters: it is none
  const inside = /\p{L} $/u.test(before) && /[ńňğąę]/.test(letter) && /^\p{L}\p{L}/u.test(next);
  return (inside ? before.trimEnd() : before) + letter + next.slice(1);
}

/** A name kept before that was done: 「´Smith」 with the accent beside its letter. */
export const accented = (name: string): string => name.replace(/([´`ˆ˜¨¯˘˙˚˝ˇ˛¸])(\p{L})/gu, (all: string, a: string, b: string) => oneLetter(a, b) || all);

const digitEnd = /\d\s?$/, digitStart = /^[-−–+]?\d/;

export function pageText(items: readonly TextPiece[]): string {
  let out = "", last: { x: number; y: number; h: number; end: number } | null = null;
  const line = () => { if (out && !out.endsWith("\n")) out += "\n"; };
  for (const p of items) {
    let over = "";
    const str = (p.str ?? "").split("\0").join(""), t = p.transform ?? [];
    // (a space PDF.js puts between two pieces says nothing of where they stand)
    if (str && !str.trim()) { if (out && !/\s$/.test(out)) out += " "; }
    else if (str) {
      const h: number = Math.hypot(t[2] ?? 0, t[3] ?? 0) || last?.h || 1, x = t[4] ?? 0, y = t[5] ?? 0, turned = Math.abs(t[1] ?? 0) > Math.abs(t[0] ?? 1);
      if (last && (turned || Math.abs(y - last.y) > 0.6 * Math.max(h, last.h) || x < last.end - 2 * h)) line();
      else if (last && !out.endsWith("\n")) {
        const up = y - last.y, small = h < 0.85 * last.h;
        if (small && digitEnd.test(out) && digitStart.test(str) && Math.abs(up) > 0.1 * h && x - last.end < 0.3 * last.h) out = out.trimEnd() + (up > 0 ? "^" : "_");
        else if (x < last.end - 0.1 * h && x > last.end - 1.2 * h && (over = joined(out, str) || (str[0] === "¸" && oneLetter("¸", out.slice(-1)) ? out.slice(0, -1) + oneLetter("¸", out.slice(-1)) + str.slice(1) : ""))) { /* set below */ }
        else if (x - last.end > 0.18 * Math.max(h, last.h) && !/\s$/.test(out) && !/^\s/.test(str)) out += " ";
      }
      out = over || out + str;
      // (what follows a raised number goes on on the line it stands on)
      last = { x, y: last && !out.endsWith("\n") && h < 0.85 * last.h && Math.abs(y - last.y) <= 0.6 * last.h ? last.y : y, h: last && h < 0.85 * last.h && Math.abs(y - last.y) <= 0.6 * last.h ? last.h : h, end: x + (p.width ?? 0) };
    }
    if (p.hasEOL) { line(); }
  }
  return out.replace(/[ \t]+\n/g, "\n").trim().normalize("NFC");
}

/** The letters of a page. */
export const letters = (text: string) => (text.match(/[\p{L}\p{N}]/gu) ?? []).length;
/** So few letters in all that is read (a number on each page): it is a scan. */
export const SCAN = 30;
/** Nothing on it, or letters that mean nothing (a font without its table): this page cannot be read or compared. */
export function readable(text: string): boolean {
  const seen = text.replace(/\s/g, ""), good = (seen.match(/[\p{L}\p{N}\p{P}\p{S}]/gu) ?? []).length;
  return letters(seen) > 0 && good >= 0.8 * [...seen].length && (seen.match(/\ufffd/g) ?? []).length < 0.05 * seen.length;
}

/** The heading over the list of references (a PDF may space its letters out: "RE FERENCES"). */
export const REFS = /^\s*(?:\d+\.?\s*)?(?:r ?e ?f ?e ?r ?e ?n ?c ?e ?s|b ?i ?b ?l ?i ?o ?g ?r ?a ?p ?h ?y|works cited|literature cited|参\s*考\s*文\s*献)\s*:?\s*$/im;
export interface Page { n: number; text: string }
/** The DOI printed on the first page ("" = none there): found here, never by AI. */
export function doiIn(text: string): string {
  const all = new Set<string>();
  for (const m of text.matchAll(/\b10\.\d{4,9}\/[^\s"'<>，。；]+/g)) {
    let d = m[0].replace(/[.,;:]+$/, "");
    // A bracket around it is none of its own
    while (/[)\]}]$/.test(d) && (d.match(/[)\]}]/g) ?? []).length > (d.match(/[([{]/g) ?? []).length) d = d.slice(0, -1).replace(/[.,;:]+$/, "");
    // Cut by the end of the line: half a DOI leads nowhere, or somewhere else
    if (/[-./_(]$/.test(m[0]) && text[m.index + m[0].length] === "\n" && /^\n[a-z\d]/.test(text.slice(m.index + m[0].length))) return "";
    all.add(d.toLowerCase() === [...all][0]?.toLowerCase() ? [...all][0] : d);
  }
  // Several on its first page: one of them is of another work, and which one is not guessed
  return all.size === 1 ? [...all][0] : "";
}
