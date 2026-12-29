// Drawings in an answer (0.5.5 灯笺 ⑫): ```svg blocks (a sketch of how something is built) and ```mermaid blocks.
// An SVG block never goes into the note as code: it is kept as a picture file, and the note shows that picture.

const SVG = /(^|\n)[ \t]*```+[ \t]*svg[^\n]*\n([\s\S]*?)\n[ \t]*```+[ \t]*(?=\n|$)/gi;
const MERMAID = /(^|\n)[ \t]*```+[ \t]*mermaid[^\n]*\n([\s\S]*?)\n[ \t]*```+[ \t]*(?=\n|$)/gi;
const ONLY = /^\s*```+[ \t]*(svg|mermaid)[^\n]*\n((?:(?!\n[ \t]*```)[\s\S])*)\n[ \t]*```+\s*$/i;

export const hasSvg = (text: string) => text.search(SVG) >= 0;
/** The one drawing an answer is, with nothing around it. */
export function onlyDrawing(text: string): { kind: "svg" | "mermaid"; code: string } | null {
  const m = ONLY.exec(text);
  return m ? { kind: m[1].toLowerCase() as "svg" | "mermaid", code: m[2] } : null;
}

/** An SVG sent bare, or in a block named otherwise, as the ```svg block it should be. */
export function fenceSvg(text: string): string {
  const put = (code: string) => "```svg\n" + code.trim().replace(/\n\s*\n/g, "\n") + "\n```";
  const bare = /^\s*(?:<\?xml[^>]*>\s*)?(<svg[\s\S]*<\/svg>)\s*$/i.exec(text);
  if (bare) return put(bare[1]);
  return text.replace(/```+[ \t]*(?:svg|xml|html)?[ \t]*\n\s*(?:<\?xml[^>]*>\s*)?(<svg(?:(?!```)[\s\S])*<\/svg>)\s*\n?[ \t]*```+/gi, (_, code: string) => put(code));
}

/** While it is being written: the words, without the code of a drawing. */
export function hideSvg(partial: string, words: string): string {
  const at = partial.search(/```+[ \t]*svg|<svg\b/i);
  return at < 0 ? partial : partial.slice(0, at) + words;
}

/** Each drawing of an answer replaced by what `by` gives for it, one after the other. */
export async function eachDrawing(text: string, kinds: readonly ("svg" | "mermaid")[], by: (code: string, kind: "svg" | "mermaid", block: string) => Promise<string>): Promise<string> {
  for (const kind of kinds) {
    let out = "", at = 0;
    for (const m of text.matchAll(kind === "svg" ? SVG : MERMAID)) {
      const from = m.index + m[1].length;
      out += text.slice(at, from) + await by(m[2], kind, text.slice(from, m.index + m[0].length));
      at = m.index + m[0].length;
    }
    text = out + text.slice(at);
  }
  return text;
}

/** An answer as words and drawings, in order. */
export function splitSvg(text: string): { md?: string; svg?: string }[] {
  const out: { md?: string; svg?: string }[] = [];
  let at = 0;
  const words = (s: string) => { if (s.trim()) out.push({ md: s.trim() }); };
  for (const m of text.matchAll(SVG)) { words(text.slice(at, m.index)); out.push({ svg: m[2] }); at = m.index + m[0].length; }
  words(text.slice(at));
  return out;
}

const MOST = 24;
const clean = (s: string) => Array.from(s.replace(/[\\/:*?"<>|#^[\]`$%{}&]/g, " ").replace(/\s+/g, " ").trim()).slice(0, MOST).join("").replace(/^[. ]+|[. ]+$/g, "");
/** What the drawing says it is: its own <title> (never one of a part of it). The white ground the plugin puts in may stand before it. */
const titleOf = (svg: string) => /^\s*(?:<\?xml[^>]*>\s*)?<svg\b[^>]*>\s*(?:<rect\b[^>]*\/>\s*)?<title[^>]*>([^<]*)<\/title>/i.exec(svg)?.[1].replace(/&(?:amp|lt|gt|quot|apos|#\w+);/g, " ") ?? "";
/** A name for the picture file: what the drawing says it is, else what was asked for (「画一个保温杯的剖面图，标出每一层」 → 保温杯的剖面图), else 「手冲记录 示意图」. */
export function drawingName(svg: string, request: string, note: string, other: string): string {
  const asked = request.split(/[，。；！？,.;!?\n]/)[0]
    .replace(/^\s*(?:请|帮我|给我|麻烦|please\b|can you\b)*\s*(?:画出|画|绘制|draw\b|sketch\b)?\s*(?:一个|一张|一幅|个|张|幅|a\b|an\b|the\b|me\b)*\s*/i, "");
  return clean(titleOf(svg)) || clean(asked) || [clean((note.split("/").pop() ?? "").replace(/\.md$/i, "")), other].filter(Boolean).join(" ");
}
/** What all versions of a drawing are called: 「实验装置-v2」 → 实验装置 (the next one is the next number nothing has yet; "实验装置 2" is another drawing). */
export const versionName = (path: string) => (path.split("/").pop() ?? path).replace(/\.svg$/i, "").replace(/-v\d{1,3}$/, "");

/** Where the note names the picture `link` stands for, the place nearest to `pos`: only the target, not a size after it. */
export function linkNear(doc: string, link: string, pos: number): { from: number; to: number; wiki: boolean } | null {
  const plain = (s: string) => { try { return decodeURI(s); } catch { return s; } }, want = plain(link.replace(/[#|].*$/, "").trim());
  let best: { from: number; to: number; wiki: boolean } | null = null;
  for (const m of doc.matchAll(/!\[\[([^\]|#\n]+)|(!\[[^\]\n]*\]\()(?:<([^>\n]+)>|([^)\s#]+))/g)) {
    const wiki = m[1] !== undefined, at = m.index + (wiki ? 3 : m[2].length), text = wiki ? m[1].replace(/\\$/, "") : m[3] ?? m[4];
    if (plain(text.trim()) !== want) continue;
    const hit = { from: at, to: at + (wiki ? text.length : m[3] !== undefined ? m[3].length + 2 : m[4].length), wiki };
    if (!best || Math.abs(at - pos) < Math.abs(best.from - pos)) best = hit;
  }
  return best;
}
