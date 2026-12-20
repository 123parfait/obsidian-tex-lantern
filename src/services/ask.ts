// ";;" makes the editor an input box: ";;三阶矩阵", ";;对上式求导", ";;项目计划表" + Tab.
// Local first (the words TeX Lantern knows, then answers you took before), AI only when needed and allowed.
// ";;" lets AI write for you: a structure (formula, derivation, table, to-dos, plan, Mermaid) or words (continue,
// translate, polish, a short summary). ";;;request" + Tab is a deep request: AI reads the note around it and thinks
// it through. ";;" alone says what it can do right here, and after text Tab lets AI go on writing.
// Requests about the text around them ("上式", "above") are worked out fresh every time, never kept.
// You can teach it: ";;以后电角度用 θ" is kept as a rule sent with every request, and ";;sxgl 就是三相功率" is a
// shortcut kept on this device (never sent to AI). No Obsidian here.

import type { Suggestion } from "../core";
import { hasTopic, intentRules } from "../features/intents";
import { FORMULAS, formulaByName } from "../features/formula-guess";
import { spokenMath } from "../core";
import type { AiMemory } from "../learning/ai-memory";
import { shortcutIn } from "../learning/own-words";
import { T as plainT, withKeys } from "../i18n";
import { needsContext } from "../context/prompts";

/** Texts here name Tab and Esc: shown as the keys you chose, or as the ✓ / ✕ buttons on a phone. */
const T = (zh: string, en: string) => withKeys(plainT(zh, en));

export * from "../context/prompts";

export const DEFAULT_TRIGGER = ";;";
export const MAX_RULES = 20;

/** deep = one more of the trigger's last sign (";;;"): AI thinks it through instead of writing quickly. */
export interface Asked { start: number; request: string; deep?: boolean }

/** How long a ";;" request may take in all (waiting, start, a second try): then a word at the cursor says why it stopped. */
export const ASK_TIMEOUT = 40000;
/** A deep request (";;;") thinks first: it gets more time. */
export const DEEP_TIMEOUT = 180000;
/** The longest request text: a quick one is a few words, a deep one may be a whole question. */
const MAX_REQUEST = 120, MAX_DEEP_REQUEST = 400;

/** Where the trigger stands in the text before the cursor on this line: [start, end), deep = one more sign in front. */
function triggerIn(lineBefore: string, trigger: string): { start: number; end: number; deep: boolean } | null {
  const t = trigger || DEFAULT_TRIGGER;
  let start: number, end: number, deep: boolean;
  if (t === DEFAULT_TRIGGER) {
    // ";" and "；" are the same sign, mixed in any way (";；", ";;；"): an input method switches mid-way (user 12-19).
    // The last run of two or more: two = quick, three or more = deep (the last three)
    const runs = [...lineBefore.matchAll(/[;；]{2,}/g)];
    const m = runs.length ? runs[runs.length - 1] : null;
    if (!m || m.index === undefined) return null;
    end = m.index + m[0].length;
    deep = m[0].length >= 3;
    start = end - (deep ? 3 : 2);
  } else {
    const i = lineBefore.lastIndexOf(t);
    if (i < 0) return null;
    end = i + t.length;
    const sign = t.charAt(t.length - 1);
    deep = i > 0 && lineBefore.charAt(i - 1) === sign;
    start = deep ? i - 1 : i;
  }
  const before = lineBefore.slice(0, start);
  // Right after ":" or "/" it is part of an address or a path ("https://…"), not a request
  if (/[:/\\]$/.test(before)) return null;
  // Inside an address ("https://example.com/a;;b", "www.…"): part of it
  if (/(?:^|\s)(?:[a-z][\w+.-]*:\/\/|www\.)\S*$/i.test(before)) return null;
  // Inside `inline code` (an odd number of ` before it): code you are quoting, not a request
  if ((before.match(/`/g)?.length ?? 0) % 2 === 1) return null;
  return { start, end, deep };
}

/** The request after the trigger at the end of the text before the cursor on this line, or null. */
export function askedOn(lineBefore: string, trigger: string): Asked | null {
  const at = triggerIn(lineBefore, trigger);
  if (!at) return null;
  const request = lineBefore.slice(at.end);
  // ";; 三阶矩阵" (a space after the trigger) is the same request; ";;" alone, or a long line, is not one
  if (!request.trim() || request.length > (at.deep ? MAX_DEEP_REQUEST : MAX_REQUEST)) return null;
  return { start: at.start, request: request.trim(), deep: at.deep };
}

/** A request after the trigger that is longer than one may be: the longest allowed, or null (user 12-19: it said nothing). */
export function tooLongOn(lineBefore: string, trigger: string): { max: number; deep: boolean } | null {
  const at = triggerIn(lineBefore, trigger);
  if (!at) return null;
  const max = at.deep ? MAX_DEEP_REQUEST : MAX_REQUEST;
  return lineBefore.slice(at.end).trim() && lineBefore.length - at.end > max ? { max, deep: at.deep } : null;
}

/** Only the trigger so far (";;" or ";;;" right before the cursor, nothing asked yet): where it starts, or null. */
export function bareOn(lineBefore: string, trigger: string): { start: number; deep: boolean } | null {
  const at = triggerIn(lineBefore, trigger);
  return at && !lineBefore.slice(at.end).trim() ? { start: at.start, deep: at.deep } : null;
}

/** Could this text still become a request: the trigger (or its first sign, still being typed), then anything? */
export function startsRequest(text: string, trigger: string): boolean {
  if (!text) return false;
  const t = trigger || DEFAULT_TRIGGER;
  if (t === DEFAULT_TRIGGER) return /^[;；]$|^[;；]{2}/.test(text);
  return text.startsWith(t) || t.startsWith(text);
}

/** A change asked for on an answer or on selected text: the text right after it (";;换成标幺值", ";;;为什么"). */
export function changeIn(text: string, trigger: string): { request: string; deep: boolean } | null {
  const t = trigger || DEFAULT_TRIGGER;
  let rest: string, deep: boolean;
  if (t === DEFAULT_TRIGGER) {
    // The same reading as on a line (triggerIn): ";" and "；" mixed freely, three = deep
    const m = /^[;；]{2,3}/.exec(text);
    if (!m) return null;
    deep = m[0].length === 3;
    rest = text.slice(m[0].length);
  } else {
    if (!text.startsWith(t)) return null;
    rest = text.slice(t.length);
    deep = rest.startsWith(t.charAt(t.length - 1));
    if (deep) rest = rest.slice(1);
  }
  return rest.length > MAX_DEEP_REQUEST ? null : { request: rest.trim(), deep };
}

/** ";;以后 X 用 cos", ";;from now on write vectors in bold": a rule to keep, or null. */
export function ruleIn(request: string): string | null {
  const m = /^(?:以后|今后|从现在起|之后都|默认)\s*(.+)$/.exec(request) ?? /^(?:from now on|always|by default)[,:]?\s+(.+)$/i.exec(request);
  return m && m[1].trim().length >= 2 ? m[1].trim() : null;
}

/** A shortcut to teach (";;sxgl 就是三相功率"), unless the short word already names a structure ("table = …"). */
export function shortcutOf(request: string, words: Record<string, string> = {}): { abbr: string; to: string } | null {
  const sc = shortcutIn(request);
  return sc && !intentRules(sc.abbr, "", sc.abbr.length, words).length ? sc : null;
}

/** Add a rule (newest last, no duplicates, at most MAX_RULES). */
export function addRule(rules: string[], rule: string): string[] {
  const out = rules.filter(r => r !== rule);
  out.push(rule);
  return out.slice(-MAX_RULES);
}

/** The longest answer taken: a quick one is a structure, a deep one may be a whole derivation. */
export const MAX_ANSWER = 4000, MAX_DEEP_ANSWER = 20000;

/** The answer to show, or null. A ```markdown wrapper is removed; a ```mermaid or code block stays as it is. */
export function readAskAnswer(raw: string, max = MAX_ANSWER): string | null {
  let a = raw.trim();
  const m = /^```(?:markdown|md)?\s*\n([\s\S]*?)\n```$/.exec(a);
  if (m) a = m[1].trim();
  if (!a || a.length > max) return null;
  return a;
}

// ---- gray text for a request (built here so the suggestion service stays short) -----------------------------------

/**
 * What to show for ";;request" at pos. from = where the trigger starts. Local answers replace the request right
 * away; otherwise a hint that Tab asks AI (or why it can't).
 */
export interface AskOpts { words: Record<string, string>; memory: AiMemory; aiOn: boolean; /** nothing but the request on this line */ ownLine?: boolean; /** the request is inside a formula */ inMath?: boolean }

/** AI is off: said as soon as ;; is typed, with where to turn it on (Tab opens the AI setup, never indents; user 12-19). */
const OFF = () => T("AI 还没打开：按 Tab 设置 AI。公式、清单这些本地就会，不用 ;;，直接写", "AI is not on yet: press Tab to set it up. Formulas, lists and such work locally with no ;; — just type them");

/** Where a ";;" with nothing after it stands: on an empty spot, right after text you wrote, or inside a formula. */
export type AskPlace = "blank" | "prose" | "math";

/** after = there is text before the trigger on its line, or on the line right above it. */
export function placeOf(textBefore: string, lineBefore: string, start: number, inMath: boolean): AskPlace {
  if (inMath) return "math";
  if (lineBefore.slice(0, start).trim()) return "prose";
  const above = textBefore.slice(0, textBefore.length - lineBefore.length);
  return above.endsWith("\n") && above.slice(above.lastIndexOf("\n", above.length - 2) + 1).trim() ? "prose" : "blank";
}

/**
 * ";;" (or ";;;") with nothing after it yet: one gray line says what it can do right here. After text you wrote,
 * Tab lets AI go on writing (id "ask-go"); everywhere else nothing is sent until you have written what you want.
 */
export function bareItems(deep: boolean, place: AskPlace, from: number, pos: number, aiOn: boolean): Suggestion[] {
  const base = { from, pos, replace: true, math: false, insert: "", keepHint: true };
  if (!aiOn) return [{ ...base, id: "ask-off", hint: OFF() }];
  if (deep) return [aiOn ? { ...base, id: "ask-here", hint: T("深度分析：写下你的问题…（AI 会看着这篇笔记仔细想）", "Deep analysis: type your question… (AI reads this note and thinks it through)") } : { ...base, id: "ask-off", hint: OFF() }];
  if (place === "math") return [{ ...base, id: "ask-here", hint: T("描述你想写的公式…", "Describe the formula you want…") }];
  if (place === "prose" && aiOn) return [{ ...base, id: "ask-go", hint: T("按 Tab 续写，或写下你的要求…", "Tab to go on writing, or type what you want…") }];
  return [{ ...base, id: "ask-here", hint: T("描述你想生成的内容…", "Describe what you want here…") }];
}

/** How many characters are selected, the way people count them (spaces and line breaks left out). */
export const countChars = (text: string) => Array.from(text.replace(/\s/g, "")).length;

/**
 * ";;" typed after selected text (editor/sel-guard.ts): what is asked changes that text. chars = how much is
 * selected; a = the request so far ("" = only the trigger yet).
 */
export function selectionItems(a: { request: string; deep: boolean }, chars: number, from: number, pos: number, aiOn: boolean): Suggestion[] {
  const base = { from, pos, replace: true, math: false, insert: "", keepHint: true };
  if (!aiOn) return [{ ...base, id: "ask-off", hint: OFF() }];
  if (!a.request) return [{ ...base, id: "ask-here", hint: a.deep
    ? T(`深度分析选中的 ${chars} 个字：写下你的问题…（Esc 退出，原文不动）`, `Deep analysis of the ${chars} selected characters: type your question… (Esc to leave, your text stays)`)
    : T(`对选中的 ${chars} 个字进行修改：写下要怎么改…（Esc 退出，原文不动）`, `Change the ${chars} selected characters: type how… (Esc to leave, your text stays)`) }];
  return [a.deep
    ? { ...base, id: "ask-deep", hint: T(`按 Tab 让 AI 仔细想着改选中的 ${chars} 个字（原文先留着，Esc 退出）`, `Tab to let AI think it through and change the ${chars} selected characters (your text stays for now, Esc to leave)`) }
    : { ...base, id: "ask", hint: T(`按 Tab 让 AI 改选中的 ${chars} 个字（原文先留着）`, `Tab to let AI change the ${chars} selected characters (your text stays for now)`) }];
}

export function askItems(a: Asked, from: number, pos: number, opts: AskOpts): Suggestion[] {
  // A ";;" line is a request you are writing: what Tab does there is always said (it is not a tip that fades)
  return askItemsFor(a, from, pos, opts).map(s => ({ ...s, keepHint: true }));
}

function askItemsFor(a: Asked, from: number, pos: number, opts: AskOpts): Suggestion[] {
  const base = { from, pos, replace: true, math: false };
  // ";;;": you ask AI to think it through. Nothing local answers that, and it is only sent when you press Tab
  if (a.deep) return [opts.aiOn
    ? { ...base, id: "ask-deep", insert: "", hint: T("按 Tab 让 AI 仔细想（比 ;; 慢，也更费额度；发出后可以接着写别的）", "Tab to let AI think it through (slower than ;; and uses more quota; you can keep writing meanwhile)") }
    : { ...base, id: "ask-off", insert: "", hint: OFF() }];
  const short = shortcutOf(a.request, opts.words);
  if (short) return [{ ...base, id: "ask-short", insert: "", hint: T(`按 Tab 记住缩写：${short.abbr} → ${short.to}（只存在这台设备上，不问 AI）`, `Tab to remember the shortcut ${short.abbr} → ${short.to} (kept on this device, AI is not asked)`) }];
  const rule = ruleIn(a.request);
  if (rule) return [{ ...base, id: "ask-rule", insert: "", hint: T(`按 Tab 记住这条规则：${rule}`, `Tab to remember this rule: ${rule}`) }];
  // A formula asked for by name (";;帕克变换", ";;maxwell's equations"): from the local library, no AI
  const named = formulaByName(a.request);
  if (named) {
    const block = named.display || opts.ownLine;
    const insert = block ? (opts.ownLine ? "" : "\n") + "$$\n" + named.tex + "\n$$" : "$" + named.tex + "$";
    const en = FORMULAS.find(([n]) => n[0] === named.name)?.[0].find(n => /^[a-z]/.test(n)) ?? named.name;
    return [{ ...base, id: "named-formula", insert, hint: T(`${named.name}（本地公式库，不花额度）· 下次不用 ;;，整行写「${named.name}」就行`, `${en} (from the local formula list, no quota) · next time no ;; needed: a line with just “${en}” is enough`) }];
  }
  // Math said in words (";;x的平方除以2", ";;i从1到n求和", ";;x squared"): read here, as a whole, no AI
  const said = spokenMath(a.request);
  if (said) {
    const block = opts.ownLine && /\\(?:int|sum|prod|lim|frac)|[=<>]/.test(said); // a whole equation on its own line: centered
    const insert = opts.inMath ? said : block ? "$$\n" + said + "\n$$" : "$" + said + "$";
    return [{ ...base, id: "spoken-math", insert, math: !!opts.inMath, hint: T("白话写成公式（本地就会，不花额度）· 下次不用 ;;，直接写", "Plain words as a formula (done locally, no quota) · next time no ;; needed, just type it") }];
  }
  const local = intentRules(a.request, "", a.request.length, opts.words).filter(s => !s.hint.endsWith("？")).map(s => ({ ...s, from, pos }));
  // A request with a topic ("学习计划", "购物清单") wants content: AI writes it first, the empty structure is next
  const topic = local.length > 0 && opts.aiOn && hasTopic(a.request) && local[0].id !== "intent:identity"; // an identity matrix is complete as it is
  // ";;" only means AI (user 12-19): what is done locally anyway says so, so ;; is not learned for everything
  if (local.length && !topic) return local.map((x, i) => i ? x : { ...x, hint: x.hint + T(" · 下次不用 ;;，直接写", " · next time no ;; needed, just type it") });
  const kept = needsContext(a.request) ? null : opts.memory.find("ask", a.request);
  if (kept) return [{ ...base, id: "remembered-ask", insert: kept.tex, hint: T("你以前收下的 AI 答案（不花额度）", "An AI answer you took before (no quota)"), learnAs: { kind: "ask", intent: kept.intent, tex: kept.tex, name: "" } }];
  if (!opts.aiOn) return [{ ...base, id: "ask-off", insert: "", hint: OFF() }];
  if (topic) return [{ ...base, id: "ask", insert: "", hint: T("按 Tab 让 AI 写一份带内容的", "Tab to let AI write it with content") }, ...local];
  return [{ ...base, id: "ask", insert: "", hint: T("按 Tab 让 AI 写", "Tab to let AI write it") }];
}

/** The request is longer than one may be: said, with what to do instead (nothing is sent). */
export function tooLongItems(t: { max: number; deep: boolean }, from: number, pos: number): Suggestion[] {
  return [{ from, pos, replace: false, math: false, insert: "", keepHint: true, id: "ask-long", hint: t.deep
    ? T(`问题太长了（;;; 后最多 ${t.max} 字）：把材料写在正文里，;;; 后只写要问什么`, `The question is too long (at most ${t.max} characters after ;;;): put the material in the note, and after ;;; only what you ask`)
    : T(`要求太长了（;; 后最多 ${t.max} 字）：长问题用 ;;;，或者把材料写在正文里`, `The request is too long (at most ${t.max} characters after ;;): use ;;; for a long question, or put the material in the note`) }];
}

/**
 * A line that is only a formula's name ("求根公式", "maxwell's equations"), nothing after it: that formula, from the
 * local list, with no ;; (user 12-19: ;; means AI; what is local works by typing it). Short names stay quiet, a
 * word in a sentence is never one.
 */
export function lineFormulaItems(lineBefore: string, lineAfter: string, pos: number): Suggestion[] {
  const name = lineBefore.trim();
  if (lineAfter.trim() || !name || (/[\u4e00-\u9fff]/.test(name) ? Array.from(name).length < 3 : name.length < 6)) return [];
  const low = name.toLowerCase().replace(/\s+/g, " ");
  const hit = FORMULAS.find(([names]) => names.some(n => n === low || n.replace(/\s+/g, "") === low.replace(/\s+/g, "")));
  if (!hit) return [];
  const [names, tex] = hit;
  const en = names.find(n => /^[a-z]/.test(n)) ?? names[0];
  const from = pos - lineBefore.length + lineBefore.indexOf(name.charAt(0));
  return [{ id: "named-formula", from, pos, replace: true, math: false, sure: 90, insert: "$$\n" + tex + "\n$$",
    hint: T(`${names[0]}（本地公式库，不花额度）`, `${en} (from the local formula list, no quota)`) }];
}

/**
 * A line that is only math said in words ("x 的平方除以 2", "a plus b equals c"): written as a formula, locally, with
 * no ;; (user 12-19: what ;; did locally must work without it). Only when the whole line reads as math.
 */
export function lineSpokenItems(lineBefore: string, lineAfter: string, pos: number): Suggestion[] {
  const text = lineBefore.trim();
  if (lineAfter.trim() || !text || text.length > 60 || /[$`\\#|，,。；;：:！!？?、]/.test(text)) return []; // a sentence is not one
  const tex = spokenMath(text);
  if (!tex || !/\\(?:frac|sqrt|sum|int|prod|lim)|[\^=+%]|\\%/.test(tex)) return [];
  const block = /\\(?:int|sum|prod|lim)|=/.test(tex);
  const from = pos - lineBefore.length + lineBefore.indexOf(text.charAt(0));
  return [{ id: "spoken-math", from, pos, replace: true, math: false, insert: block ? "$$\n" + tex + "\n$$" : "$" + tex + "$",
    hint: T("白话写成公式（本地就会，不花额度）", "Plain words as a formula (done locally, no quota)") }];
}
