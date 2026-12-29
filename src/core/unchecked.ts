// 「21%〔待查〕」 (user 12-27): a number AI wrote that nothing backs stays in the note with this right after it, as plain
// text, so it also stands in a PDF or without the plugin. It goes only when you take it away. While it is there the
// number is no basis for anything: AI wrote it, and nobody has looked it up. Pure.

/** Both languages, whichever is on: the note may have been written with the other one. */
export const UNCHECKED = /〔(?:待查|unverified)〕/g;
/** …right after a number (also inside a formula). */
const AFTER = /^\s*(?:\\text\{)?〔(?:待查|unverified)〕/;
export const uncheckedAt = (text: string, end: number): boolean => AFTER.test(text.slice(end, end + 24));

const BEHIND = /[-−]?\d[\d.,，:：/~–—-]*(?:\s*[^\s\d|，。；、,;〔〕（）()]{1,8})?[*=~_`\]]*\s*(?:\\text\{)?〔(?:待查|unverified)〕/g;
/** 「〔待查〕 图里的 45、60 没有找到出处」 under a drawing: those of it are none either. */
const DRAWN = /(`{3,}[^\n]*\n[^]*?\n`{3,})(\n\n〔(?:待查|unverified)〕 (?:图里的|no source found for) )([^\n]*?)( 没有找到出处| in this drawing)/g;
const blank = (s: string) => s.replace(/[^\n]/g, " ");

/** The text with every such number blanked out, all else at its place: what may be compared against. */
export function withoutUnchecked(text: string): string {
  if (!text.includes("〔")) return text;
  return text.replace(DRAWN, (_m, code: string, lead: string, nums: string, end: string) => nums.split(/、|, /).filter(Boolean).reduce((c, n) => c.split(n).join(blank(n)), code) + blank(lead + nums + end))
    .replace(BEHIND, blank);
}
