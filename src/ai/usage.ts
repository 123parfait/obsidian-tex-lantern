// What the AI really used, as Claude Code / Codex report it, and today's numbers for the settings page.
// Request counts are exact. Tokens are the programs' own numbers when they report them; a request without a report
// gets a rough estimate, kept apart and labeled as such. None of this can tell how much of a subscription is left:
// the programs add their own context, and plans count usage their own way.

/** Tokens one request used, as the program reported them. cache = read from / written to the prompt cache. */
export interface TokenUsage { input: number; output: number; cache: number }

/** Kinds of AI request, to see which ones are worth it (acceptance per kind). */
export type AiKind = "formula" | "rewrite" | "manual" | "auto" | "quick" | "deep" | "test";
export const AI_KINDS: AiKind[] = ["formula", "rewrite", "manual", "auto", "quick", "deep"];

/** The two kinds of AI task: ";;" quick writing and ";;;" deep requests. Their use is also counted apart. */
export type TaskKind = "quick" | "deep";
export interface ModeUse { requests: number; done: number; failed: number; cancelled: number; tokens: number; rough: number }
const emptyMode = (): ModeUse => ({ requests: 0, done: 0, failed: 0, cancelled: 0, tokens: 0, rough: 0 });
const isTask = (k: AiKind | undefined): k is TaskKind => k === "quick" || k === "deep";

/** Where an answer came from without asking AI. */
export type Saved = "cache" | "local" | "memory";

export interface AiUsage {
  day: string;          // local date, YYYY-MM-DD
  requests: number;     // every request sent today, including failed ones and retries
  auto: number;         // sent by TeX Lantern itself (these count toward the daily cap)
  failed: number;       // failed or timed out
  cancelled: number;    // stopped by you before the answer came (not failures)
  modes: Record<TaskKind, ModeUse>; // AI tasks, quick and deep apart: sent, answered, failed, cancelled, tokens
  retries: number;      // sent again after the first try failed (included in requests)
  measured: number;     // requests whose tokens the program reported
  tokens: number;       // reported tokens: input + output + cache
  cacheTokens: number;  // part of `tokens` read from / written to the prompt cache
  rough: number;        // rough estimate for requests without a report (about 1 token per 3 characters)
  saved: Record<Saved, number>;                          // requests not needed: cached answer, local answer, remembered answer
  kinds: Record<string, { asked: number; accepted: number }>; // per kind: requests sent, answers taken with Tab
  accepted: number;     // suggestions taken with Tab today (all of them)
  acceptedAi: number;   // of which an AI answer that cost a request today or earlier (not remembered ones)
  /** How long the last answers took (ms, newest last, at most 20), and how many came from an already running process. */
  times: number[];
  warm: number;
  cold: number;
  /** Requests and tokens of each AI apart (ai/which.ts aiKey). What was sent before this was kept is in none of them. */
  by: Record<string, AiShare>;
}
/** What one AI did today: requests, reported tokens, and the rough estimate for those without a report. */
export interface AiShare { requests: number; tokens: number; rough: number }

/** One day of the trend: how many suggestions were taken and how many of them needed AI. */
export interface DayStat { day: string; accepted: number; acceptedAi: number; requests: number }
const KEEP_DAYS = 200;

export const emptyUsage = (day = ""): AiUsage => ({
  day, requests: 0, auto: 0, failed: 0, cancelled: 0, modes: { quick: emptyMode(), deep: emptyMode() }, retries: 0, measured: 0, tokens: 0, cacheTokens: 0, rough: 0,
  saved: { cache: 0, local: 0, memory: 0 }, kinds: {}, accepted: 0, acceptedAi: 0, times: [], warm: 0, cold: 0, by: {},
});
const KEEP_TIMES = 20;

/** Today's local date (the day turns at the user's midnight, not UTC). */
export function localDay(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

/** Old saved data (v0.3.0 before this: day / requests / rough tokens) → today's shape. */
export function readUsage(raw: unknown): AiUsage {
  const u: AiUsage = Object.assign(emptyUsage(), raw && typeof raw === "object" ? raw : {});
  u.saved = Object.assign({ cache: 0, local: 0, memory: 0 }, u.saved);
  u.kinds = Object.assign({}, u.kinds);
  u.by = Object.assign({}, u.by);
  u.modes = { quick: Object.assign(emptyMode(), u.modes?.quick), deep: Object.assign(emptyMode(), u.modes?.deep) };
  if (typeof u.cancelled !== "number") u.cancelled = 0;
  u.times = Array.isArray(u.times) ? u.times.filter(t => typeof t === "number").slice(-KEEP_TIMES) : [];
  // before real numbers existed, "tokens" was the rough estimate
  if (raw && typeof raw === "object" && !("measured" in raw)) { u.rough = u.tokens; u.tokens = 0; }
  return u;
}

/** Rough token count (about 1 token per 3 characters for mixed Chinese/English/LaTeX). Only used without a report. */
export const roughTokens = (text: string) => Math.ceil(text.length / 3);

/** The token report in a Claude Code result (`--output-format json`, or a stream-json "result" line). */
export function claudeUsage(result: unknown): TokenUsage | null {
  const u = (result as { usage?: Record<string, unknown> } | null)?.usage;
  if (!u || typeof u !== "object") return null;
  const n = (k: string) => (typeof u[k] === "number" ? u[k] : 0);
  if (!["input_tokens", "output_tokens"].some(k => typeof u[k] === "number")) return null;
  return { input: n("input_tokens"), output: n("output_tokens"), cache: n("cache_read_input_tokens") + n("cache_creation_input_tokens") };
}

/** The reply text and token report from Claude Code's `--output-format json` (null = not that format). */
export function claudeJson(out: string): { text: string; usage: TokenUsage | null; error: boolean } | null {
  const start = out.indexOf("{");
  if (start < 0) return null;
  try {
    const j = JSON.parse(out.slice(start)) as { type?: string; result?: unknown; is_error?: boolean };
    if (j.type !== "result") return null;
    return { text: typeof j.result === "string" ? j.result : "", usage: claudeUsage(j), error: j.is_error === true };
  } catch { return null; }
}

/**
 * Token report and reply text from `codex exec --json` (one JSON event per line). Usage arrives in "turn.completed"
 * events; Codex counts cached input inside input_tokens, so it is split out here.
 */
export function codexEvents(out: string): { text: string; usage: TokenUsage | null } {
  const sum: TokenUsage = { input: 0, output: 0, cache: 0 };
  let reported = false, text = "";
  for (const line of out.split("\n")) {
    if (!line.trim().startsWith("{")) continue;
    let e: { type?: string; usage?: Record<string, unknown>; item?: { type?: string; item_type?: string; text?: unknown } };
    try { e = JSON.parse(line) as typeof e; } catch { continue; }
    const usage = e.usage;
    if (e.type === "turn.completed" && usage) {
      const n = (k: string) => { const v = usage[k]; return typeof v === "number" ? v : 0; };
      const cached = n("cached_input_tokens");
      sum.input += Math.max(0, n("input_tokens") - cached); sum.output += n("output_tokens"); sum.cache += cached; reported = true;
    }
    const it = e.item;
    if (e.type === "item.completed" && it && (it.type ?? it.item_type) === "agent_message" && typeof it.text === "string") text = it.text;
  }
  return { text, usage: reported ? sum : null };
}

/** Keeps today's numbers (they start over at local midnight) and the daily trend. */
export class UsageBook {
  constructor(private get: () => { aiUsage: AiUsage; aiDays: DayStat[] }, private changed: () => void = () => {}, private now = () => new Date()) {}

  /** Today's numbers (a new day starts empty; yesterday goes into the trend). */
  today(): AiUsage {
    const s = this.get(), day = localDay(this.now());
    if (s.aiUsage.day !== day) {
      const old = s.aiUsage;
      if (old.day && (old.accepted || old.requests)) this.keepDay(old);
      s.aiUsage = emptyUsage(day);
    }
    return s.aiUsage;
  }

  private keepDay(u: AiUsage) {
    const days = this.get().aiDays;
    const i = days.findIndex(d => d.day === u.day);
    const stat = { day: u.day, accepted: u.accepted, acceptedAi: u.acceptedAi, requests: u.requests };
    if (i >= 0) days[i] = stat; else days.push(stat);
    days.sort((a, b) => a.day.localeCompare(b.day));
    if (days.length > KEEP_DAYS) days.splice(0, days.length - KEEP_DAYS);
  }

  private share(ai: string): AiShare { return (this.today().by[ai] ??= { requests: 0, tokens: 0, rough: 0 }); }

  /** A request is about to be sent. ai = which one it goes to (ai/which.ts). */
  sent(kind: AiKind, auto: boolean, retry = false, ai = "") {
    const u = this.today();
    u.requests++;
    if (ai) this.share(ai).requests++;
    if (auto) u.auto++;
    if (retry) u.retries++;
    if (kind !== "test" && !retry) (u.kinds[kind] ??= { asked: 0, accepted: 0 }).asked++;
    if (isTask(kind)) u.modes[kind].requests++;
    this.changed();
  }

  /** The provider refused before sending (busy with the previous one): take the count back. */
  notSent(kind: AiKind, auto: boolean, ai = "") {
    const u = this.today();
    if (ai) { const s = this.share(ai); s.requests = Math.max(0, s.requests - 1); }
    u.requests = Math.max(0, u.requests - 1);
    if (auto) u.auto = Math.max(0, u.auto - 1);
    const k = u.kinds[kind];
    if (k && kind !== "test") k.asked = Math.max(0, k.asked - 1);
    if (isTask(kind)) u.modes[kind].requests = Math.max(0, u.modes[kind].requests - 1);
    this.changed();
  }

  /**
   * Tokens of a request: the program's own numbers, or a rough estimate when it reported none. Also for a request
   * that failed or was cancelled after the program had used some. kind = which AI task it was, if one.
   */
  answered(usage: TokenUsage | null, prompt: string, reply: string, kind?: AiKind, ai = "") {
    const u = this.today();
    if (usage) {
      const all = usage.input + usage.output + usage.cache;
      u.measured++; u.tokens += all; u.cacheTokens += usage.cache;
      if (ai) this.share(ai).tokens += all;
      if (isTask(kind)) u.modes[kind].tokens += all;
    } else {
      const rough = roughTokens(prompt) + roughTokens(reply);
      u.rough += rough;
      if (ai) this.share(ai).rough += rough;
      if (isTask(kind)) u.modes[kind].rough += rough;
    }
    this.changed();
  }

  /** An AI task's request came back with an answer. */
  done(kind: AiKind) { if (isTask(kind)) { this.today().modes[kind].done++; this.changed(); } }

  /** How long an answer took, and whether a process was already running for it (no start-up wait). */
  took(ms: number, warm: boolean | null) {
    const u = this.today();
    u.times.push(Math.round(ms));
    if (u.times.length > KEEP_TIMES) u.times.splice(0, u.times.length - KEEP_TIMES);
    if (warm === true) u.warm++; else if (warm === false) u.cold++; // null: nothing to start (a web service)
    this.changed();
  }

  /** It failed (error, timeout, not signed in). */
  failed(kind?: AiKind) {
    const u = this.today();
    u.failed++;
    if (isTask(kind)) u.modes[kind].failed++;
    this.changed();
  }

  /** You stopped it before the answer came: counted apart, it is not a failure. */
  cancelled(kind?: AiKind) {
    const u = this.today();
    u.cancelled++;
    if (isTask(kind)) u.modes[kind].cancelled++;
    this.changed();
  }

  /** A request that was not needed. */
  saved(why: Saved) { this.today().saved[why]++; this.changed(); }

  /** A suggestion was taken with Tab. ai = the AI kind that produced it (null = local, including remembered answers). */
  accepted(ai: AiKind | null) {
    const u = this.today();
    u.accepted++;
    if (ai) { u.acceptedAi++; (u.kinds[ai] ??= { asked: 0, accepted: 0 }).accepted++; }
    this.changed();
  }

  /** Automatic requests sent today (for the daily cap). */
  autoToday(): number { return this.today().auto; }

  /** All days with data, oldest first, today included. */
  days(): DayStat[] {
    const u = this.today();
    const past = this.get().aiDays.filter(d => d.day !== u.day);
    return [...past, { day: u.day, accepted: u.accepted, acceptedAi: u.acceptedAi, requests: u.requests }];
  }
}

/** Share of taken suggestions that needed no AI (null = nothing taken yet). */
export const localRate = (accepted: number, acceptedAi: number): number | null => accepted ? 1 - acceptedAi / accepted : null;

/** AI answers taken ÷ AI requests sent (null = nothing asked). */
export function acceptRate(u: AiUsage): number | null {
  let asked = 0, accepted = 0;
  for (const k of AI_KINDS) { asked += u.kinds[k]?.asked ?? 0; accepted += u.kinds[k]?.accepted ?? 0; }
  return asked ? Math.min(1, accepted / asked) : null;
}

/** The trend by week, oldest first (at most `weeks`): the local-solved share of each week with data. */
export function weeklyLocal(days: DayStat[], weeks = 8, today = new Date()): { label: string; rate: number }[] {
  const out: { label: string; rate: number }[] = [];
  const dayMs = 86_400_000;
  const end = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  for (let w = weeks - 1; w >= 0; w--) {
    const from = end - (w * 7 + 6) * dayMs, to = end - w * 7 * dayMs;
    let a = 0, ai = 0;
    for (const d of days) {
      const [y, m, dd] = d.day.split("-").map(Number);
      const t = new Date(y, m - 1, dd).getTime();
      if (t >= from && t <= to) { a += d.accepted; ai += d.acceptedAi; }
    }
    const r = localRate(a, ai);
    if (r !== null) out.push({ label: w === 0 ? "this" : String(w), rate: r });
  }
  return out;
}

/** How many suggestions you took in the last 7 days that needed no AI (user 12-19: show what works locally). */
export function localThisWeek(days: DayStat[], today = new Date()): number {
  const end = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime(), from = end - 6 * 86_400_000;
  let n = 0;
  for (const d of days) {
    const [y, m, dd] = d.day.split("-").map(Number);
    const t = new Date(y, m - 1, dd).getTime();
    if (t >= from && t <= end) n += Math.max(0, d.accepted - d.acceptedAi);
  }
  return n;
}
