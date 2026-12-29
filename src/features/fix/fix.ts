import { Suggestion } from "../../core";
import { oneTimes } from "../../core/times";

const FULLWIDTH: Record<string, string> = { "，": ",", "（": "(", "）": ")", "＝": "=", "＋": "+", "－": "-", "：": ":", "；": ";", "【": "[", "】": "]", "｛": "\\{", "｝": "\\}", "＜": "<", "＞": ">", "｜": "|", "×": "\\times ", "÷": "\\div " };

/** Common beginner mistakes inside a formula; returns the fixed formula and what was wrong, or null. */
export function fixTex(src: string): { fixed: string; what: string[] } | null {
  if (/[\u4e00-\u9fa5]/.test(src) && !/[\\^_]/.test(src)) return null; // probably money like "$5 和 $", not a formula
  let t = src;
  const what: string[] = [];
  const fw = oneTimes(t).replace(/[，（）＝＋－：；【】｛｝＜＞｜×÷]/g, c => FULLWIDTH[c]);
  if (fw !== t) { t = fw; what.push("中文符号换成英文符号"); }
  const sup = t.replace(/([\^_])([A-Za-z0-9]{2,})/g, "$1{$2}");
  if (sup !== t) { t = sup; what.push("多个字的上下标加上 {}"); }
  if (/^\s|\s$/.test(t) && t.trim()) { t = t.trim(); what.push("去掉 $ 旁边的空格"); }
  const lefts = (t.match(/\\left\b/g) ?? []).length, rights = (t.match(/\\right\b/g) ?? []).length;
  if (lefts > rights) { t += " \\right.".repeat(lefts - rights); what.push("补上缺的 \\right"); }
  let depth = 0;
  for (let i = 0; i < t.length; i++) {
    if (t[i] === "\\") { i++; continue; }
    if (t[i] === "{") depth++;
    else if (t[i] === "}") depth--;
  }
  if (depth > 0) { t += "}".repeat(depth); what.push("补上缺的 }"); }
  return t !== src ? { fixed: t, what } : null;
}

/** Just closed an inline formula with $: offer a fix if it has a common mistake. */
export function fixJustClosed(lineBefore: string, pos: number): Suggestion | null {
  const m = lineBefore.match(/(^|[^$\\])\$([^$]+)\$$/);
  if (!m) return null;
  const r = fixTex(m[2]);
  if (!r) return null;
  const whole = "$" + m[2] + "$";
  return { id: "fix-formula", from: pos - whole.length, pos, insert: "$" + r.fixed + "$§", replace: true, hint: "这个公式有点小问题，按 Tab 修好：" + r.what.join("、"), math: false };
}

/** 「￥x+1￥」: the Chinese keyboard gives ￥ where $ is meant (0.5.5). */
export function currency(before: string, pos: number): Suggestion | null {
  const m = /[￥¥]([^￥¥$]+)[￥¥]$/.exec(before);
  // an amount ("￥5￥") or a sentence between two prices is not a formula
  if (!m || !/[A-Za-z\\=^_]/.test(m[1]) || /[\u4e00-\u9fa5。、]/.test(m[1].replace(/\\text\{[^}]*\}/g, ""))) return null;
  const tex = (fixTex(m[1])?.fixed ?? m[1]).trim();
  return { id: "quick-dollar", from: pos - m[0].length, pos, insert: `$${tex}$§`, replace: true, math: false, sure: 96, hint: "￥ 换成 $，就是公式", preview: { tex } };
}
