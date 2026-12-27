// AI completion through the local Claude Code / Codex CLI (the user's subscription), or a web API with the user's own key.
import { getProvider, listProviders } from "./providers";
import { LANG } from "../i18n";
import { AiKind, AiUsage, DayStat, UsageBook } from "./usage";
import type { AskImage, Effort } from "./provider";
import { type AiPick, aiKey, pickOf } from "./which";

export type AiSettings = Omit<AiPick, "aiModelDeep"> & Partial<Pick<AiPick, "aiModelDeep">>;

export interface AiAnswer { replace: number; insert: string; hint: string }

export function buildPrompt(before: string, after: string, inMath: boolean, styleNote = ""): string {
  return `You complete text inline in an Obsidian note (Markdown + LaTeX, often a Chinese/English engineering paper).
The cursor is at ⟨|⟩.${styleNote ? " " + styleNote : ""} ${inMath ? "The cursor is INSIDE a LaTeX formula ($...$ or $$...$$): write LaTeX only, no $ signs unless closing the formula." : "The cursor is in normal Markdown text."}

Do ONE of these, whichever helps most:
0. If the current line is only a short word naming a note structure (e.g. "grid", "清单", "表格", "steps", "warning"), replace that word with the Markdown structure (a 2-column table skeleton, "- [ ] " items, "1. " items, "## ", "> [!note] ", a code fence, "$$ $$"…).
1. If the words right before the cursor describe math in plain language (Chinese or English, e.g. "x 的平方除以 2", "sum of a_i from 1 to n"), replace those words with the LaTeX (inside $...$ if not already in a formula).
2. If the user wrote broken Markdown/LaTeX right before the cursor, replace it with the fixed version.
3. Otherwise continue what the user is writing: a short natural continuation (at most one sentence, or the rest of the formula). Match the language and style.

Reply with ONLY this JSON on one line, nothing else:
{"replace": <how many characters right before the cursor to delete, 0 for pure continuation>, "insert": "<text to insert>", "hint": "${LANG === "en" ? "<plain-English tip, at most 10 words, telling a beginner what this does, e.g. Fraction: top first, then bottom>" : "<≤20 字的大白话，告诉新手这样写会得到什么，如：分数，先写上面再写下面>"}"}

Text before the cursor (last part of the note):
"""${before}⟨|⟩${after}"""`;
}

export function parseAnswer(text: string, maxReplace: number): AiAnswer | null {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return null;
  // Models often forget to escape LaTeX backslashes inside JSON: "\frac" would read as form feed + "rac"
  const plain = tryParse(m[0], maxReplace);
  if (plain && !/[\f\b\t\r]|\n[a-z]/.test(plain.insert)) return plain;
  const fixed = escapeLatex(m[0]);
  return tryParse(fixed, maxReplace) ?? plain;
}

/**
 * Double the backslashes of LaTeX commands a model forgot to escape in JSON ("\\frac" → "\\\\frac"), and any backslash that
 * cannot start a JSON escape. Written without lookbehind: older iPhones/iPads cannot even load a file that uses it.
 */
export function escapeLatex(json: string): string {
  return json
    .replace(/(^|[^\\])\\(?=[a-zA-Z]{2,})/g, "$1\\\\")
    .replace(/\\\\|\\(["/bfnrtu])|\\/g, (all: string, esc?: string) => all === "\\\\" ? all : esc ? all : "\\\\");
}

type Loose = Record<string, unknown>;

function tryParse(raw: string, maxReplace: number): AiAnswer | null {
  try {
    const j = JSON.parse(raw) as Loose;
    const insert = typeof j.insert === "string" ? j.insert : "";
    const replace = Math.max(0, Math.min(maxReplace, Number(j.replace) | 0));
    if (!insert.trim()) return null;
    return { replace, insert, hint: typeof j.hint === "string" ? j.hint.slice(0, 60) : "" };
  } catch {
    return null;
  }
}

/** How one request is counted: its kind (for acceptance per kind) and whether TeX Lantern sent it by itself. */
export interface AskHow {
  timeoutMs?: number;
  kind?: AiKind;
  auto?: boolean;
  /** The answer so far, while it is being written. */
  onPartial?: (text: string) => void;
  /** The Check button: also learn which model the program really uses, where it can tell. */
  check?: boolean;
  onModel?: (model: string) => void;
  /** Deep requests think harder (default low). */
  effort?: Effort;
  /** Another model than the one in the settings for this request (deep requests may have their own). */
  model?: string;
  /** Another AI than the one chosen now: a request goes on with the AI it began with, also when you switch meanwhile. */
  ai?: AiPick;
  /** An AI task: may run next to another request. */
  parallel?: boolean;
  /** The longest answer to ask for, in tokens (web APIs). */
  maxTokens?: number;
  /** Called when the answer stopped at that limit: it is not whole. */
  onCut?: () => void;
  /** Gets a function that stops this request at once; it then ends with Error("cancelled") and counts as cancelled. */
  onStop?: (stop: () => void) => void;
  /** Pictures that go along (";;;" only). */
  images?: AskImage[];
  /** How many requests may be on their way at once (a program on this computer opens that many processes at most). */
  lanes?: number;
}

/** Sends prompts to whichever backend the settings name; knows nothing about any backend itself. */
export class AiClient {
  /** Today's numbers and the trend (saved in the settings). */
  readonly usage: UsageBook;
  constructor(private settings: () => AiSettings & { aiUsage: AiUsage; aiDays: DayStat[] }, onUse: () => void = () => {}, private key: (base: string) => string = () => "", private worked: (ai: AiPick) => void = () => {}) {
    this.usage = new UsageBook(settings, onUse);
  }

  /** The AI chosen now, as it stands. */
  chosen(): AiPick { const s = this.settings(); return pickOf({ ...s, aiModelDeep: s.aiModelDeep ?? null }); }

  private provider(id: string) {
    if (id === "off") throw new Error("AI 已关闭");
    const p = getProvider(id);
    if (!p) throw new Error("Unknown AI backend: " + id);
    return p;
  }

  /**
   * One request. Counted before it is sent (so failures count too); tokens are what the program reports,
   * a retry inside the provider counts as one more request.
   */
  async ask(prompt: string, how: AskHow | number = {}): Promise<string> {
    const h = typeof how === "number" ? { timeoutMs: how } : how;
    const s = h.ai ?? this.chosen(), who = aiKey(s), kind = h.kind ?? "manual", book = this.usage;
    const provider = this.provider(s.aiBackend);
    book.sent(kind, !!h.auto, false, who);
    let reported = false, warm: boolean | null = null;
    const t0 = Date.now();
    // One time limit for the whole request: waiting behind another one, starting the program, a second try. Whatever
    // a program does, the request ends by then (so "AI is writing…" never stays for good).
    const timeoutMs = h.timeoutMs ?? 30000, deadline = t0 + timeoutMs;
    let timer = 0;
    const late = new Promise<never>((_, no) => { timer = window.setTimeout(() => no(new Error("timeout")), timeoutMs + 300); });
    try {
      const reply = await Promise.race([late, provider.ask({
        command: provider.http ? s.aiBaseUrl : s.aiCommand, apiKey: provider.http ? this.key(s.aiBaseUrl) : undefined, model: h.model ?? s.aiModel, prompt, images: h.images, timeoutMs, deadline,
        onUsage: u => { if (u) { reported = true; book.answered(u, prompt, "", kind, who); } },
        onRetry: () => book.sent(kind, !!h.auto, true, who),
        onPartial: h.onPartial,
        queue: !h.auto || !!h.parallel, // what you asked for (and every AI task) waits for a request on its way instead of being refused
        onPath: w => { warm = w; },
        check: h.check, onModel: h.onModel,
        effort: h.effort, parallel: h.parallel, lanes: h.lanes, maxTokens: h.maxTokens, onCut: h.onCut, onStop: h.onStop,
      })]);
      if (!reported) book.answered(null, prompt, reply, kind, who);
      this.worked(s);
      book.took(Date.now() - t0, warm);
      book.done(kind);
      return reply;
    } catch (e) {
      const msg = (e as Error).message;
      // Three ways to end without an answer, counted apart: never sent, stopped by you, really failed
      if (msg === "busy") book.notSent(kind, !!h.auto, who); else if (msg === "cancelled") book.cancelled(kind); else book.failed(kind);
      throw e;
    } finally {
      window.clearTimeout(timer);
      if (!provider.http) this.watchIdle(); // a program may be kept open now
    }
  }

  stop() { listProviders().forEach(p => p.stop()); this.stopWatching(); }

  /** Start the chosen program ahead of the first request, if it keeps one open (sends nothing, no quota). */
  warmUp() {
    const s = this.settings();
    const p = s.aiBackend === "off" ? undefined : getProvider(s.aiBackend);
    if (!p?.warmUp) return; // nothing is kept open for it (a web service): nothing to start, nothing to watch
    p.warmUp(s.aiCommand, s.aiModel);
    this.watchIdle();
  }

  /** Stop a kept-open program nobody used for a long time. True while one is still open. */
  sweep(): boolean { return listProviders().map(p => p.sweep?.() ?? false).some(Boolean); }

  /** Check once a minute for an idle program to close, only while one is open: no timer runs when nothing is open. */
  private idleTimer: number | null = null;
  private watchIdle() {
    if (this.idleTimer !== null) return;
    this.idleTimer = window.setInterval(() => { if (!this.sweep()) this.stopWatching(); }, 60_000);
  }
  private stopWatching() { if (this.idleTimer !== null) window.clearInterval(this.idleTimer); this.idleTimer = null; }
}

/** Prompt for guessing the whole formula the user is about to write right after typing $ (kept short: ~1k tokens). */
export function formulaPrompt(context: string, styleNote = ""): string {
  return `The user just typed $ to start a LaTeX formula in a note. From the text before it, guess the formula they are about to write.
Reply with ONLY one line of JSON: {"tex": "<the LaTeX, no $ signs>", "name": "${LANG === "en" ? "<what it is, at most 6 words>" : "<它是什么，≤12 字>"}"}
If you cannot tell, reply {"tex": ""}.${styleNote ? "\n" + styleNote : ""}

Text before the $:
"""${context.slice(-600)}"""`;
}

/** Prompt for writing long plain-text math ("三十除以12，除以16乘以300=200", pinyin, typos) as one LaTeX formula. */
export function rewritePrompt(text: string, styleNote = ""): string {
  return `The user typed math as plain words (Chinese, pinyin, or English, maybe with typos) in a note. Write it as ONE LaTeX formula that means exactly the same, keeping their numbers and order.
Reply with ONLY one line of JSON: {"tex": "<the LaTeX, no $ signs>", "name": ""}
If it is not math, reply {"tex": ""}.${styleNote ? "\n" + styleNote : ""}

Text:
"""${text.slice(-300)}"""`;
}

/** Read {"tex", "name"} (fixing unescaped LaTeX backslashes); null when the model was unsure. */
export function parseFormula(text: string): { tex: string; name: string } | null {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return null;
  // A raw \f, \b, \t or \r in the text means a LaTeX backslash was read as a JSON escape ("\frac" → form feed + "rac")
  const read = (raw: string, strict: boolean) => {
    try {
      const j = JSON.parse(raw) as Loose;
      if (typeof j.tex !== "string" || !j.tex.trim() || (strict && /[\f\b\t\r]/.test(j.tex))) return null;
      return { tex: j.tex.trim().replace(/^\$+|\$+$/g, ""), name: (typeof j.name === "string" ? j.name : "").slice(0, 40) };
    } catch { return null; }
  };
  return read(m[0], true) ?? read(escapeLatex(m[0]), false) ?? read(m[0], false);
}
