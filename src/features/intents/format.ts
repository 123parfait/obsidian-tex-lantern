// "123加粗" → **123**: format the text already on the line. The command word must be at the start or the end
// of the line, and the line must not read like a sentence about formatting ("这里需要加粗处理").
import { EN_MAKE, EN_NOT_TEXT_END, EN_NOT_TEXT_START, FORMAT_WORDS, ZH_INTO, ZH_NOT_TEXT_END, ZH_NOT_TEXT_START } from "./data/format-words";

export interface Formatted { kind: string; text: string; out: string }
const MAX_TEXT = 40;

const WRAP: Record<string, (t: string) => string> = {
  bold: t => `**${t}**`, italic: t => `*${t}*`, highlight: t => `==${t}==`, strike: t => `~~${t}~~`, "inline-code": t => "`" + t + "`",
  link: t => `[[${t}]]`, heading: t => `## ${t}`, todo: t => `- [ ] ${t}`, quote: t => `> ${t}`, formula: t => `$${t}$`,
};
const byLength = (l: string[]) => [...l].sort((a, b) => b.length - a.length);
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const alt = (l: string[]) => byLength(l).map(esc).join("|");

/** Text that may be formatted: short, not a sentence, not already marked up. */
function okText(t: string, zh: boolean): boolean {
  t = t.trim();
  if (!t || t.length > MAX_TEXT || /[。！？!?]/.test(t) || /^[#>\-*`$=~|[]/.test(t) || /(\*\*|==|~~|`|\$|\[\[)/.test(t)) return false;
  // (also while "显示" is still being typed: "高亮显")
  if (zh) return !ZH_NOT_TEXT_END.some(w => t.endsWith(w)) && !ZH_NOT_TEXT_START.some(w => t.startsWith(w) || w.startsWith(t));
  const words = t.toLowerCase().split(/\s+/);
  if (words.length > 6) return false;
  if (words.length === 1 && EN_NOT_TEXT_START.some(w => w.startsWith(words[0]))) return false; // "quote o…" while typing "of"
  return !EN_NOT_TEXT_END.includes(words[words.length - 1]) && !EN_NOT_TEXT_START.some(w => (words.join(" ") + " ").startsWith(w + " "));
}

const make = (kind: string, text: string): Formatted => ({ kind, text: text.trim(), out: WRAP[kind](text.trim()) });

/** The format command on this line, if it is one. */
export function formatCommand(line: string): Formatted | null {
  const s = line.normalize("NFKC").replace(/[。.!！]+$/, "").trim();
  if (!s || s.length > MAX_TEXT + 16) return null;
  // "二级标题 实验方法", "level 2 heading: Method": that heading, with the words in it
  const h = /^([一二三四五六1-6])\s*级标题(?:\s*[:：]\s*|\s+)(.+)$/.exec(s) ?? /^(?:level\s*([1-6])\s*heading|h([1-6]))(?:\s*:\s*|\s+)(.+)$/i.exec(s);
  if (h) { const name = h[h.length - 1].trim(), l = "一二三四五六".indexOf(h[1]) + 1 || Number(h[1] ?? h[2]); if (name.length <= MAX_TEXT && !/^#/.test(name)) return { kind: "heading", text: name, out: "#".repeat(l) + " " + name }; }
  for (const [kind, w] of Object.entries(FORMAT_WORDS)) {
    const zhVerb = alt(w.zhVerbs), zhNoun = alt(w.zhNouns), into = alt(ZH_INTO);
    // 把X加粗 / 把X变成粗体 / 将X设为标题
    const ba = s.match(new RegExp(`^(?:把|将)(.+?)(?:(?:${into})(?:${zhNoun}${zhVerb ? "|" + zhVerb : ""})|${zhVerb || "\\u0000"})$`));
    if (ba && okText(ba[1], true)) return make(kind, ba[1]);
    // X加粗 / X变成粗体 / X变成标题
    if (zhVerb) { const m = s.match(new RegExp(`^(.+?)(?:${zhVerb})$`)); if (m && /[^\s]/.test(m[1]) && okText(m[1], true)) return make(kind, m[1]); }
    { const m = s.match(new RegExp(`^(.+?)(?:${into})(?:${zhNoun})$`)); if (m && okText(m[1], true)) return make(kind, m[1]); }
    // 加粗X (verbs only; the text right after)
    if (zhVerb) { const m = s.match(new RegExp(`^(?:${zhVerb})[:：\\s]*(.+)$`)); if (m && okText(m[1], true)) return make(kind, m[1]); }
    const lower = s.toLowerCase();
    // make X bold / turn X into a heading / format X as code
    const mk = lower.match(new RegExp(`^(?:${alt(EN_MAKE)})\\s+(.+?)\\s+(?:into\\s+|as\\s+|to\\s+)?(?:${alt([...w.enNouns, ...w.enAfter])})$`));
    if (mk && okText(s.slice(lower.indexOf(mk[1]), lower.indexOf(mk[1]) + mk[1].length), false)) return make(kind, s.slice(lower.indexOf(mk[1]), lower.indexOf(mk[1]) + mk[1].length));
    // bold X
    if (w.enVerbs.length) { const m = lower.match(new RegExp(`^(?:${alt(w.enVerbs)})\\s+(.+)$`)); if (m && okText(m[1], false)) return make(kind, s.slice(s.length - m[1].length)); }
    // X bold / X in bold / X as code
    const after = lower.match(new RegExp(`^(.+?)\\s+(?:${alt(w.enAfter)})$`));
    if (after && okText(after[1], false) && !new RegExp(`^(?:${alt(EN_MAKE)})\\s`).test(after[1])) return make(kind, s.slice(0, after[1].length));
  }
  return null;
}

const ZH_NAME: Record<string, string> = { bold: "加粗", italic: "变成斜体", highlight: "用荧光笔标出来", strike: "划掉", "inline-code": "变成代码字体", link: "变成链到笔记的链接", heading: "变成标题", todo: "变成一条待办", quote: "变成引用", formula: "变成公式" };
const EN_NAME: Record<string, string> = { bold: "Make “X” bold", italic: "Make “X” italic", highlight: "Highlight “X”", strike: "Cross out “X”", "inline-code": "Show “X” in code font", link: "Turn “X” into a link to a note", heading: "Turn “X” into a heading", todo: "Turn “X” into a to-do", quote: "Turn “X” into a quote", formula: "Turn “X” into a formula" };
const short = (t: string) => (t.length > 12 ? t.slice(0, 11) + "…" : t);
export const formatHint = (f: Formatted) => `把「${short(f.text)}」${ZH_NAME[f.kind]}`;
export const formatHintEn = (f: Formatted) => EN_NAME[f.kind].replace("X", short(f.text));
