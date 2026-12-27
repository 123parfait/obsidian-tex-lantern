import { Cmd, COMMANDS, ENVS } from "./commands";
import { EN, PINYIN, ZH } from "./words";
import { Mode, Suggestion, editDistance, fixZhTypos, ins, leadingMath, messyMath, nearestWord, spokenMath, spokenSoFar, wholeMath } from "../../core";

const BS = "\\";
const NAMES = COMMANDS.map(c => c.name);
/** How many { are still open (escaped \{ \} do not count); below 0: more } than {. */
function depth(tex: string): number {
  let open = 0;
  for (let i = 0; i < tex.length; i++) {
    if (tex[i] === "\\") { i++; continue; }
    if (tex[i] === "{") open++;
    else if (tex[i] === "}") open--;
  }
  return open;
}
/** Every { has its }. */
const balanced = (tex: string) => depth(tex) === 0;
/** A command name with a letter or two wrong ("sqrr", "frca") → the command meant, as a suggestion that replaces it. */
function typoCommand(word: string, from: number, pos: number, backslash: boolean): Suggestion | null {
  const name = nearestWord(word, NAMES);
  const c = name ? COMMANDS.find(x => x.name === name) : undefined;
  if (!c) return null;
  return { id: "typo:" + c.name, from, pos, insert: BS + c.name + (c.tpl ?? ""), replace: true, math: true, label: BS + c.name,
    hint: `是 ${BS}${c.name} 吧${backslash ? "" : "（前面要加 \\）"}：${c.hint}` };
}

/** Only one word to change, and the word hints below know it ("a 阿尔法", "x squared", "(a+b)开根号"): leave it to them. */
function oneWord(content: string): boolean {
  const words = content.replace(/\\[A-Za-z]+/g, " ").match(/[一-龥]+|[A-Za-z]{3,}(?: [A-Za-z]{3,})*/g) ?? [];
  if (words.length !== 1) return false;
  // the word hints change the word at the end only: "根号x" (something after the word) is read as a whole instead
  if (!content.trimEnd().endsWith(words[0])) return false;
  const w = words[0].replace(/^的/, "");
  return ZH.some(z => z[0] === w) || EN.some(e => e[0] === w.toLowerCase()) || /^(?:开根号|平方根|开方|立方根|开立方)$/.test(w);
}

export function mathRules(pos: number, content: string, mode: Mode, before: string, after: string): Suggestion | Suggestion[] | null {
  // Just opened a formula
  if (content === "") {
    if (after.startsWith("$")) return null;
    // $ typed in front of text that is already there: wrap that math as a whole, never put a $ next to the cursor
    if (after.trim()) {
      if (after.includes("$")) return null; // another formula follows on this line: leave it alone
      const lead = leadingMath(after);
      if (!lead) return null;
      const close = mode === "display" ? "$$" : "$";
      return { id: "wrap-after", from: pos, pos, to: pos + lead.len, insert: lead.tex + close + "§", replace: true, math: true,
        hint: "把后面的算式放进公式里", preview: { tex: lead.tex, display: mode === "display" } };
    }
    if (mode === "inline") return ins("open-inline", pos, "§$", "要写数学式？写在两个 $ 中间");
    return ins("open-display", pos, "\n§\n$$", "这样写的公式会单独占一行、居中，适合重要的式子");
  }

  // \begin{env → complete environment name, before any rule about words: "align" and "matrix" here are names, not requests
  const env = before.match(/\\begin\{([a-zA-Z]*)$/);
  if (env) {
    const typed = env[1];
    // Obsidian may have added the } already ("Auto pair brackets"): write over it. With pairing off a } here closes
    // something further out ("\frac{\begin{cas|}") and stays: then the formula has one } too few
    const over = after.startsWith("}") && depth(content + after.split("$")[0]) <= 0 ? 1 : 0;
    // The name typed in full comes first: only its } and the rest are missing
    return ENVS.filter(e => e.name.startsWith(typed)).sort((a, b) => Number(b.name === typed) - Number(a.name === typed))
      .map(e => ({ ...ins("env:" + e.name, pos, e.name.slice(typed.length) + "}\n" + (e.body ?? "§") + "\n" + BS + "end{" + e.name + "}", e.hint, e.name), to: pos + over }));
  }
  // Math said in words inside the formula ("$x的平方除以2", "$i从1到n求和a_i"): when ALL of it reads, the whole thing
  // as LaTeX (core of 0.4.3: plain words → formula with no AI). Half-typed words fall through to the word hints below.
  if (/[一-龥]|[a-z]{3,}/i.test(content) && !content.includes("\n") && !/\\[a-zA-Z]*$/.test(content) && !oneWord(content) && !content.endsWith("百")) { // "…除以百": 百分之 is still being typed
    const said = spokenMath(content, 2); // while typing in a formula, a long chain of words stays with AI (no half hints)
    if (said && said.replace(/\s/g, "") !== content.replace(/\s/g, ""))
      return { id: "spoken-math", from: pos - content.length, pos, insert: said + (said.includes("§") ? "" : "§"), replace: true, math: true,
        hint: "这段白话写成公式", preview: { tex: said.replace("§", ""), display: mode === "display" } };
    // Said halfway ("x的平方加"): understood so far; say so instead of going quiet
    const soFar = spokenSoFar(content);
    if (soFar && soFar.start === 0) return { id: "spoken-wait", from: pos, pos, insert: "", replace: false, math: true, hint: "接着写，写完就能变成公式", preview: { tex: soFar.tex, display: mode === "display" } };
  }

  // A long run of words instead of symbols ("π加上20除以百分之16乘以13立方根"): turn it into a formula as a whole
  // when every part can be read; otherwise say nothing (AI may), rather than change only the last word
  if (messyMath(content, true)) {
    const whole = wholeMath(content);
    if (!whole) return null;
    return { id: "whole-math", from: pos - content.length, pos, insert: whole + "§", replace: true, math: true,
      hint: "整串换成公式的写法", preview: { tex: whole, display: mode === "display" } };
  }

  // Chinese word → LaTeX: exact matches (longest first), then words that start with what was typed.
  // A same-sounding wrong character ("平放") is read as the word meant, and the hint says the right one.
  const zh = before.match(/[一-龥]+$/);
  if (zh) {
    const w = fixZhTypos(zh[0]).text;
    const typo = w !== zh[0] ? fixZhTypos(zh[0]).fixed.map(([bad, good]) => `是「${good}」不是「${bad}」`).join("，") + "，" : "";
    // "8开根号", "x立方根": the root of what comes right before it
    const root = before.slice(0, before.length - zh[0].length).match(/(\d+(?:\.\d+)?|[A-Za-z]|\([^()]*\))$/);
    const post = w.match(/(?:的)?(开根号|平方根|开方|立方根|开立方)$/);
    if (root && post && post[0].length === w.length) {
      const x = root[1].startsWith("(") ? root[1].slice(1, -1) : root[1];
      const tex = (post[1].includes("立方") ? BS + "sqrt[3]{" : BS + "sqrt{") + x + "}";
      return [{ id: "zh-root", from: pos - zh[0].length - root[1].length, pos, insert: tex + "§", replace: true, math: true,
        hint: typo + (post[1].includes("立方") ? `${x} 的立方根写成 ${BS}sqrt[3]{${x}}` : `开根号写成 ${BS}sqrt{${x}}，数放在 {} 里`) }];
    }
    const out: Suggestion[] = [];
    const seen = new Set<string>();
    const add = (z: [string, string, string], len: number, exact: boolean) => {
      if (seen.has(z[0])) return;
      seen.add(z[0]);
      const space = /^[\^_]/.test(z[1]) && len === zh[0].length && before[before.length - len - 1] === " " ? 1 : 0; // "x 平方"
      out.push({ id: "zh:" + z[0], from: pos - len - space, pos, insert: z[1], replace: true, hint: typo ? typo + z[2] : `${z[0]} → ${z[2]}`, math: true, label: z[0], fit: 2 * len + (exact ? 1 : 0) });
    };
    for (let len = w.length; len > 0; len--) {
      const tail = w.slice(w.length - len);
      ZH.filter(z => z[0] === tail).forEach(z => add(z, len, true));
    }
    // Words that start with what was typed: only for 2+ characters or the whole run ("加上" must not suggest 上标)
    for (let len = w.length; len > 0; len--) {
      const tail = w.slice(w.length - len);
      if (len < 2 && len < w.length) continue;
      ZH.filter(z => z[0].startsWith(tail) && z[0] !== tail).forEach(z => add(z, len, false));
    }
    return out;
  }

  // Pinyin from an input method left in English mode: "xpingfang" → x^{2}
  const py = before.match(/[a-z]+$/)?.[0];
  if (py) {
    const pyHit = (word: string, len: number, zhWord: string): Suggestion[] | null => {
      const z = ZH.find(e => e[0] === zhWord);
      return z ? [{ id: "py:" + word, from: pos - len, pos, insert: z[1], replace: true, hint: `输入法还是英文？要写${zhWord}吗`, math: true, label: zhWord }] : null;
    };
    for (const [word, zhWord] of PINYIN) if (py.endsWith(word)) { const hit = pyHit(word, word.length, zhWord); if (hit) return hit; }
    // A letter or two wrong ("pingfnag"): the closest pinyin word at the end, unless it is still being typed
    const words = PINYIN.map(p => p[0]).filter(w => w.length >= 5);
    let best: { word: string; len: number; d: number } | null = null;
    for (let len = 4; len <= py.length && len <= 14; len++) {
      const tail = py.slice(-len);
      if (words.some(w => w.startsWith(tail))) { best = null; break; }
      const near = nearestWord(tail, words);
      if (near) { const d = editDistance(tail, near); if (!best || d < best.d) best = { word: near, len, d }; }
    }
    if (best) { const hit = pyHit(best.word, best.len, PINYIN.find(p => p[0] === best.word)![1]); if (hit) return hit; }
  }

  // English plain words → LaTeX: whole phrase first, then phrases that start with what was typed (≥4 letters)
  if (/[a-z]$/i.test(before) && !/\\[a-zA-Z]*$/.test(before) && !/\\(text|mathrm|operatorname)\{[^}]*$/.test(before)) {
    const low = before.toLowerCase();
    const exact: Suggestion[] = [], partial: Suggestion[] = [];
    for (const [phrase, tex, shown] of EN) {
      for (let k = phrase.length; k >= 4; k--) {
        const head = phrase.slice(0, k);
        if (!low.endsWith(head)) continue;
        const startAt = low.length - k;
        if (startAt > 0 && /[a-z\\]/i.test(low[startAt - 1])) continue; // must start at a word boundary
        // "x squared": the space before goes too, or it would read "x ^{2}"
        const space = /^[\^_]/.test(tex) && low[startAt - 1] === " " ? 1 : 0;
        const item: Suggestion = { id: "en:" + phrase, from: pos - k - space, pos, insert: tex, replace: true, hint: `${phrase} → ${shown}`, math: true, label: phrase, fit: 2 * k + (k === phrase.length ? 1 : 0) };
        (k === phrase.length ? exact : partial).push(item);
        break;
      }
    }
    if (exact.length || partial.length) return [...exact, ...partial];
  }

  // \begin{env} typed by hand → close it
  let m = before.match(/\\begin\{([a-zA-Z*]+)\}$/);
  if (m && !after.includes(BS + "end{")) {
    const env = ENVS.find(e => e.name === m![1]);
    return ins("end-env", pos, "\n" + (env?.body ?? "§") + "\n" + BS + "end{" + m[1] + "}", env ? env.hint : "开头写了 begin，结尾要配一个 end，帮你补上");
  }
  // \left( → \right)
  m = before.match(/\\left([([|.]|\\\{)$/);
  if (m) {
    const close: Record<string, string> = { "(": ")", "[": "]", "|": "|", ".": ".", "\\{": "\\}" };
    // Obsidian may have added ) ] } already ("Auto pair brackets"): write over it instead of doubling it
    const paired: Record<string, string> = { "(": ")", "[": "]", "\\{": "}" };
    const over = paired[m[1]] && after.startsWith(paired[m[1]]) ? 1 : 0;
    return { ...ins("left-right", pos, " § " + BS + "right" + close[m[1]], "这种括号会跟着里面的内容自动变高"), to: pos + over };
  }

  // \cmd prefix: exact match first, then every command that starts with what was typed
  m = before.match(/\\([a-zA-Z]+)$/);
  if (m) {
    const typed = m[1];
    const out: Suggestion[] = [];
    const exact = COMMANDS.find(c => c.name === typed);
    if (exact) out.push({ ...ins("cmd:" + exact.name, pos, exact.tpl && !after.startsWith("{") ? exact.tpl : "", exact.hint, BS + exact.name), fit: 2 * typed.length + 1 });
    for (const c of COMMANDS)
      if (c.name.startsWith(typed) && c.name !== typed)
        out.push({ ...ins("cmd:" + c.name, pos, c.name.slice(typed.length) + (c.tpl ?? ""), c.hint, BS + c.name), fit: 2 * typed.length });
    if (!out.length && !/^[a-zA-Z]/.test(after)) { const t = typoCommand(typed, pos - typed.length - 1, pos, true); if (t) return t; }
    return out;
  }

  // Two-letter Greek names with the backslash forgotten ("$mu", "$pi"): sure enough as a whole word
  m = before.match(/(?:^|[^\\a-zA-Z])(mu|nu|pi)$/);
  if (m && !/^[a-zA-Z]/.test(after) && !/\\(text|mathrm|operatorname)\{[^}]*$/.test(before))
    return { id: "cmd:" + m[1], from: pos - 2, pos, insert: BS + m[1], replace: true, hint: (COMMANDS.find(c => c.name === m![1])?.hint ?? m[1]) + "（前面要加 \\）", math: true, label: BS + m[1] };
  // A bare word like "alp" or "frac" (backslash forgotten) → \alpha, \frac{}{}
  m = before.match(/(?:^|[^\\a-zA-Z])([a-zA-Z]{3,})$/);
  if (m && !/\\(text|mathrm|operatorname)\{[^}]*$/.test(before)) {
    const word = m[1];
    // the command spelled out in full comes before longer ones ("subset" → \subset, then \subseteq)
    const hits: Cmd[] = COMMANDS.filter(c => c.name.startsWith(word)).sort((a, b) => Number(b.name === word) - Number(a.name === word));
    if (!hits.length && !/^[a-zA-Z]/.test(after)) { const t = typoCommand(word, pos - word.length, pos, false); if (t) return t; }
    if (hits.length) return hits.map(c => ({
      id: "cmd:" + c.name, from: pos - word.length, pos, insert: BS + c.name + (c.tpl ?? ""), replace: true,
      hint: c.hint + "（前面要加 \\）", math: true, label: BS + c.name, fit: 2 * word.length + (c.name === word ? 1 : 0),
    }));
  }

  // Next step after a finished part: \sum_{i=1} → ^{n}, \frac{a} → {b}
  m = before.match(/\\(sum|prod|int|iint|oint)_\{[^{}]*\}$/);
  if (m && !after.startsWith("^"))
    return ins("upper-" + m[1], pos, "^{§}", "下面写好了，再写上面的数（比如 n）");
  m = before.match(/\\(frac|dfrac|binom)\{[^{}]*\}$/);
  if (m && !after.startsWith("{"))
    return ins("second-" + m[1], pos, "{§}", m[1] === "binom" ? "再写下面那个数" : "上面写好了，这一格写下面（分母）");

  // ^ or _ just typed
  if (/[\^_]$/.test(before) && !after.startsWith("{")) {
    const sup = before.endsWith("^");
    return ins(sup ? "sup" : "sub", pos, "{§}",
      sup ? "写右上角的小字（比如平方 2）；超过一个字要放进 {}" : "写右下角的小字（比如 i）；超过一个字要放进 {}");
  }

  // x^10 → x^{10}: without {} only the first character becomes small
  m = content.match(/([\^_])([A-Za-z0-9]{2,})$/);
  if (m && !/^[A-Za-z0-9]/.test(after)) {
    const sup = m[1] === "^";
    return { id: sup ? "brace-sup" : "brace-sub", from: pos - m[2].length, pos, insert: "{" + m[2] + "}", replace: true, math: true,
      hint: sup ? `不加 {} 只有第一个字变小，整个 ${m[2]} 放进 {} 才都在右上角` : `不加 {} 只有第一个字变小，整个 ${m[2]} 放进 {} 才都在右下角` };
  }

  // a/b → \frac{a}{b}: a real fraction, top over bottom
  m = content.match(/(?:^|[\s=+\-*,(<>])(\([^()]+\)|[A-Za-z0-9.]+)\/(\([^()]+\)|[A-Za-z0-9.]+)$/);
  if (m && !/^[A-Za-z0-9(]/.test(after)) {
    const bare = (x: string) => x.startsWith("(") ? x.slice(1, -1) : x;
    const whole = m[1] + "/" + m[2];
    return { id: "slash-frac", from: pos - whole.length, pos, insert: BS + "frac{" + bare(m[1]) + "}{" + bare(m[2]) + "}", replace: true, math: true,
      hint: "斜杠也能用；换成上下叠起来的分数会更清楚" };
  }

  // (…\frac…) → \left( … \right): brackets that grow with what is inside
  if (content.endsWith(")")) {
    let depth = 0, open = -1;
    for (let i = content.length - 1; i >= 0; i--) {
      const c = content[i];
      if (c === ")" && content[i - 1] !== "\\") depth++;
      else if (c === "(" && content[i - 1] !== "\\") { depth--; if (depth === 0) { open = i; break; } }
    }
    const inner = open >= 0 ? content.slice(open + 1, -1) : "";
    const pre = content.slice(0, Math.max(0, open));
    if (open >= 0 && /\\(d?frac|sum|int|prod|sqrt|binom|begin)/.test(inner) && !/\\(left|big|Big|bigg|Bigg)[lr]?\s*$/.test(pre) && !/\\right\s*$/.test(content.slice(0, -1)))
      return { id: "grow-parens", from: pos - inner.length - 2, pos, insert: BS + "left(" + inner + BS + "right)", replace: true, math: true,
        hint: "括号里有分数这类高的东西，这样括号会跟着变高" };
  }

  // Close inline math
  // (not inside an open { } or \left( \right): Tab first hops out of those)
  if (mode === "inline" && !/\s$/.test(before) && !after.includes("$") && balanced(content) && !/^\s*(?:[)\]}]|\\right)/.test(after))
    return ins("close-inline", pos, "$", "写完了？补一个 $ 收尾");
  return null;
}
