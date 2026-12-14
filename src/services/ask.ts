// ";;" makes the editor an input box: ";;三阶矩阵", ";;对上式求导", ";;项目计划表" + Tab.
// Local first (the words TeX Lantern knows, then answers you took before), AI only when needed and allowed.
// AI writes Markdown structures only (formula, derivation, table, to-dos, plan template, Mermaid): no translating,
// no summaries. Requests about the text around them ("上式", "above") are worked out fresh every time, never kept.
// You can teach it: ";;以后电角度用 θ" is kept as a rule sent with every request, and ";;sxgl 就是三相功率" is a
// shortcut kept on this device (never sent to AI). No Obsidian here.

import type { Suggestion } from "../core";
import { hasTopic, intentRules } from "../features/intents";
import { FORMULAS, formulaByName } from "../features/formula-guess";
import { spokenMath } from "../core";
import type { AiMemory } from "../learning/ai-memory";
import { shortcutIn } from "../learning/own-words";
import { T } from "../i18n";

export const DEFAULT_TRIGGER = ";;";
export const MAX_RULES = 20;

export interface Asked { start: number; request: string }

/** How long a ";;" request may take in all (waiting, start, a second try): then a word at the cursor says why it stopped. */
export const ASK_TIMEOUT = 40000;

/** The request after the trigger at the end of the text before the cursor on this line, or null. */
export function askedOn(lineBefore: string, trigger: string): Asked | null {
  const t = trigger || DEFAULT_TRIGGER;
  // With a Chinese input method on, ";;" comes out as "；；": the same trigger
  const wide = t === DEFAULT_TRIGGER ? lineBefore.lastIndexOf("；；") : -1;
  const narrow = lineBefore.lastIndexOf(t);
  const i = Math.max(wide, narrow);
  if (i < 0) return null;
  const request = lineBefore.slice(i + (i === narrow ? t.length : 2));
  // ";; 三阶矩阵" (a space after the trigger) is the same request; ";;" alone, or a long line, is not one
  if (!request.trim() || request.length > 120) return null;
  return { start: i, request: request.trim() };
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

/** Things TeX Lantern does not do (it writes structure, it does not write content for you). */
export function refused(request: string): boolean {
  return /翻译|译成|总结|概括|摘要|润色|改写成|扩写|续写|写一篇|写篇|作文|translate|summari[sz]e|paraphrase|rewrite this|essay|polish/i.test(request);
}

/** Does the request lean on the text around it? Then it is worked out from it each time and never kept. */
export function needsContext(request: string): boolean {
  return /上式|上面|上一|前面|前文|刚才|这个式|这个公式|该式|此式|上述|下式|左边|右边|above|previous|preceding|this (formula|equation|expression)|that (formula|equation)|the last|\bit\b/i.test(request);
}

/** Add a rule (newest last, no duplicates, at most MAX_RULES). */
export function addRule(rules: string[], rule: string): string[] {
  const out = rules.filter(r => r !== rule);
  out.push(rule);
  return out.slice(-MAX_RULES);
}

export function askPrompt(request: string, before: string, inMath: boolean, rules: string[], styleNote = ""): string {
  const ctx = needsContext(request) ? `\nThe note so far (the request may refer to it, e.g. "the formula above"):\n${before.slice(-1500)}\n` : "";
  return `You write Markdown for an Obsidian note (Markdown + LaTeX). The user typed a short request where the cursor is; answer with what should replace it.
Only write Markdown structures: formulas ($...$ in a sentence, $$...$$ on their own line), derivations (aligned), tables, to-do lists, lists, plan templates, Mermaid diagrams in a \`\`\`mermaid block, callouts.
Do not translate, summarize, explain or chat. No text before or after the answer.${inMath ? " The cursor is INSIDE a formula: answer with LaTeX only, no $ signs." : ""}${styleNote ? "\n" + styleNote : ""}${rules.length ? "\nThe user's own rules:\n" + rules.map(r => "- " + r).join("\n") : ""}${ctx}
Request: ${request}`;
}

/** The answer to show, or null. A ```markdown wrapper is removed; a ```mermaid or code block stays as it is. */
export function readAskAnswer(raw: string): string | null {
  let a = raw.trim();
  const m = /^```(?:markdown|md)?\s*\n([\s\S]*?)\n```$/.exec(a);
  if (m) a = m[1].trim();
  if (!a || a.length > 4000) return null;
  return a;
}

// ---- gray text for a request (built here so the suggestion service stays short) -----------------------------------

/**
 * What to show for ";;request" at pos. from = where the trigger starts. Local answers replace the request right
 * away; otherwise a hint that Tab asks AI (or why it can't).
 */
export interface AskOpts { words: Record<string, string>; memory: AiMemory; aiOn: boolean; /** nothing but the request on this line */ ownLine?: boolean; /** the request is inside a formula */ inMath?: boolean }

export function askItems(a: Asked, from: number, pos: number, opts: AskOpts): Suggestion[] {
  // A ";;" line is a request you are writing: what Tab does there is always said (it is not a tip that fades)
  return askItemsFor(a, from, pos, opts).map(s => ({ ...s, keepHint: true }));
}

function askItemsFor(a: Asked, from: number, pos: number, opts: AskOpts): Suggestion[] {
  const base = { from, pos, replace: true, math: false };
  const short = shortcutOf(a.request, opts.words);
  if (short) return [{ ...base, id: "ask-short", insert: "", hint: T(`按 Tab 记住缩写：${short.abbr} → ${short.to}（只存在这台设备上，不问 AI）`, `Tab to remember the shortcut ${short.abbr} → ${short.to} (kept on this device, AI is not asked)`) }];
  const rule = ruleIn(a.request);
  if (rule) return [{ ...base, id: "ask-rule", insert: "", hint: T(`按 Tab 记住这条规则：${rule}`, `Tab to remember this rule: ${rule}`) }];
  if (refused(a.request)) return [{ ...base, id: "ask-no", insert: "", hint: T("这里只帮你写格式（公式、表格、清单、图），不翻译、不总结", "This only writes structure (formulas, tables, lists, diagrams): no translating or summaries") }];
  // A formula asked for by name (";;帕克变换", ";;maxwell's equations"): from the local library, no AI
  const named = formulaByName(a.request);
  if (named) {
    const block = named.display || opts.ownLine;
    const insert = block ? (opts.ownLine ? "" : "\n") + "$$\n" + named.tex + "\n$$" : "$" + named.tex + "$";
    const en = FORMULAS.find(([n]) => n[0] === named.name)?.[0].find(n => /^[a-z]/.test(n)) ?? named.name;
    return [{ ...base, id: "named-formula", insert, hint: T(`${named.name}（本地公式库，不花额度）`, `${en} (from the local formula list, no quota)`) }];
  }
  // Math said in words (";;x的平方除以2", ";;i从1到n求和", ";;x squared"): read here, as a whole, no AI
  const said = spokenMath(a.request);
  if (said) {
    const block = opts.ownLine && /\\(?:int|sum|prod|lim|frac)|[=<>]/.test(said); // a whole equation on its own line: centered
    const insert = opts.inMath ? said : block ? "$$\n" + said + "\n$$" : "$" + said + "$";
    return [{ ...base, id: "spoken-math", insert, math: !!opts.inMath, hint: T("白话写成公式（本地就会，不花额度）", "Plain words as a formula (done locally, no quota)") }];
  }
  const local = intentRules(a.request, "", a.request.length, opts.words).filter(s => !s.hint.endsWith("？")).map(s => ({ ...s, from, pos }));
  // A request with a topic ("学习计划", "购物清单") wants content: AI writes it first, the empty structure is next
  const topic = local.length > 0 && opts.aiOn && hasTopic(a.request) && local[0].id !== "intent:identity"; // an identity matrix is complete as it is
  if (local.length && !topic) return local;
  const kept = needsContext(a.request) ? null : opts.memory.find("ask", a.request);
  if (kept) return [{ ...base, id: "remembered-ask", insert: kept.tex, hint: T("你以前收下的 AI 答案（不花额度）", "An AI answer you took before (no quota)"), learnAs: { kind: "ask", intent: kept.intent, tex: kept.tex, name: "" } }];
  if (!opts.aiOn) return [{ ...base, id: "ask-off", insert: "", hint: T("这个要 AI 才能写：先在设置里打开 AI", "This needs AI: turn AI on in the settings first") }];
  if (topic) return [{ ...base, id: "ask", insert: "", hint: T("按 Tab 让 AI 写一份带内容的", "Tab to let AI write it with content") }, ...local];
  return [{ ...base, id: "ask", insert: "", hint: T("按 Tab 让 AI 写（停一下它也会自己写）", "Tab to let AI write it (or just pause)") }];
}
