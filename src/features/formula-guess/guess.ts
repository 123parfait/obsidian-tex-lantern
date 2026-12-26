// Right after $ (or $$) is typed with nothing inside yet: guess the whole formula.
// Three sources, each labeled so the user knows where a guess came from:
//   library  — a well-known formula named in the text before ("由勾股定理可得 $")
//   notes    — a formula the user wrote in a similar spot in their own notes
//   kept     — an AI answer you took before for similar words, reused without asking AI again
//   ai       — the local AI's guess (only when AI is set up and the setting is on)
import { T } from "../../i18n";
import { MathCtx, Mode, Suggestion, messyMath, plainMath, wholeMath } from "../../core";

export interface FormulaSources {
  named: { name: string; tex: string }[];
  learned: { tex: string }[];
  ai: { tex: string; name: string } | null;
  /** An AI answer taken before for similar words (free this time). */
  kept?: { tex: string; name: string } | null;
  /** Formulas you wrote yourself after these words, on two lines or more (learning/own-words.ts). */
  own?: { name: string; tex: string }[];
}

/** Candidates for an empty, just-opened formula. pos = cursor (right after the $), after = rest of the line. */
export function formulaGuesses(pos: number, mode: Mode, after: string, src: FormulaSources): Suggestion[] {
  if (mode === "none") return [];
  const out: Suggestion[] = [];
  const seen = new Set<string>();
  const norm = (t: string) => t.replace(/\s+/g, "");
  const add = (id: string, tex: string, hint: string) => {
    if (!tex.trim() || seen.has(norm(tex))) return;
    seen.add(norm(tex));
    const closed = mode === "inline" ? after.startsWith("$") : after.startsWith("$$");
    const insert = mode === "inline" ? tex + (closed ? "" : "$§") : closed ? tex : "\n" + tex + "\n$$§";
    out.push({ id, from: pos, pos, insert, replace: false, hint, math: true, label: tex, preview: { tex, display: mode === "display" }, cand: `${id}:${norm(tex)}` }); // each formula learned on its own
  };
  for (const o of src.own ?? []) add("own-guess", o.tex, T(`你在「${o.name}」后面写过这条公式`, `You wrote this formula after “${o.name}” before`));
  for (const n of src.named) add("formula-guess", n.tex, T(`前面提到「${n.name}」，猜你要写这条`, `You mentioned “${n.name}” — this one?`));
  if (src.kept) add("remembered", src.kept.tex, T("你以前收下过这条（AI 写的），这次不花额度", "AI wrote this for you before; free this time"));
  if (src.ai) add("ai-formula", src.ai.tex, "✨ " + T("AI 猜：", "AI guess: ") + (src.ai.name || T("这条公式", "this formula")));
  for (const l of src.learned) add("learned-guess", l.tex, T("你在笔记里类似的地方写过这条", "You wrote this in a similar spot before"));
  return out;
}

/** The text a guess is based on: everything before the opening $ / $$, trimmed (also the AI cache key). */
export function guessContext(textBefore: string, start: number, mode: Mode, offset = 0): string {
  return textBefore.slice(0, Math.max(0, start - offset - (mode === "display" ? 2 : 1))).trimEnd().slice(-300);
}

/** Sentence endings that usually come right before a formula ("可得", "公式为：", "we get") → worth asking AI early. */
export const LEADS_TO_FORMULA = /(可得|得到|得出|公式为|公式是|表示为|写成|满足|定义为|如下|公式|关系式|方程)[：:]?\s*$|\b(is given by|we get|we have|yields|is defined as|as follows|equals)\s*:?\s*$/i;

/** Long, messy plain-text math the rules leave alone, for AI to write as one formula. from = where it starts. */
export interface MessySpan { from: number; text: string; inMath: boolean; key: string }

/**
 * The messy plain-text math right before the cursor ("三十除以12，除以16乘以300=200", or inside a formula
 * "π加上20除以百分之16乘以13立方根"), or null when the rules can read it (they handle it) or it is not math.
 */
export function messySpan(textBefore: string, lineBefore: string, ctx: MathCtx, offset = 0): MessySpan | null {
  const pos = offset + textBefore.length;
  if (ctx.zone === "text") {
    const m = messyMath(lineBefore, false);
    if (!m) return null;
    const pm = plainMath(lineBefore);
    if (pm && pm.start <= m.start) return null;
    return { from: pos - lineBefore.length + m.start, text: m.text, inMath: false, key: "rewrite:" + m.text };
  }
  if (ctx.zone === "math" && ctx.mode !== "none") {
    const content = textBefore.slice(ctx.start - offset);
    if (content.includes("\n") || !messyMath(content, true) || wholeMath(content)) return null;
    return { from: ctx.start, text: content.trimEnd(), inMath: true, key: "rewrite:" + content.trimEnd() };
  }
  return null;
}

/** AI's formula for a messy span, as a suggestion that replaces it (and closes the formula if needed). */
export function rewriteSuggestion(span: MessySpan, tex: string, pos: number, mode: Mode, after: string, kept = false): Suggestion {
  const insert = !span.inMath ? "$" + tex + "$§" : tex + (mode === "inline" && !after.startsWith("$") ? "$" : "") + "§";
  return { id: kept ? "remembered-rewrite" : "ai-rewrite", from: span.from, pos, insert, replace: true, math: span.inMath, label: tex,
    hint: kept ? T("跟你上次收下的写法一样，这次不花额度", "Same as the one you took last time; free this time") : "✨ " + T("AI 把这串写成公式", "AI wrote this as a formula"),
    preview: { tex, display: mode === "display" } };
}
