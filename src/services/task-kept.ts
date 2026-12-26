// Answers whose place is gone (0.5.0, from a user review). A note changed while it was closed (another editor, a
// sync tool) and a request can no longer be found for sure: its answer is never put anywhere by guessing, but it is
// not thrown away either: it was waited for and paid for. It is kept here, in memory only: at most 5, for 30 minutes,
// tidied when looked at (no timer), gone when the plugin stops. A task you cancelled yourself is never kept.
// The command "Bring back the latest AI answer" shows them at the cursor as gray text; Tab puts one in.
import type { Suggestion } from "../core";
import type { Rested } from "./fresh-gate";
import { T as plainT, withKeys } from "../i18n";

const T = (zh: string, en: string) => withKeys(plainT(zh, en));

export const MAX_KEPT = 5;
export const KEPT_MS = 30 * 60 * 1000;

export interface Kept { id: number; answer: string; request: string; note: string; math: boolean; deep: boolean; at: number; /** What it rests on (fresh-gate.ts). */ rests?: Rested }

export class KeptAnswers {
  private list: Kept[] = [];
  private nextId = 1;
  constructor(private now: () => number = Date.now) {}

  keep(k: Omit<Kept, "id" | "at">) {
    if (!k.answer.trim()) return;
    this.tidy();
    this.list.unshift({ ...k, id: this.nextId++, at: this.now() });
    if (this.list.length > MAX_KEPT) this.list.length = MAX_KEPT;
  }
  /** Newest first. */
  all(): Kept[] { this.tidy(); return [...this.list]; }
  /** One was put into the note: it is not kept any longer. */
  taken(id: number) { this.list = this.list.filter(k => k.id !== id); }
  clear() { this.list = []; }
  private tidy() { const now = this.now(); this.list = this.list.filter(k => now - k.at < KEPT_MS); }
}

/** Said once at the cursor of the note whose request was lost. */
export function lostItem(pos: number, running: boolean): Suggestion {
  return { id: "task-kept-note", from: pos, pos, insert: "", replace: false, math: false, keepHint: true,
    hint: running
      ? T("原位置已变化，AI 还在写；写好后可以用命令「找回最近的 AI 答案」拿回来", "The request's place changed while AI is still writing; once done, get it back with the command \"Bring back the latest AI answer\"")
      : T("原位置已变化，AI 答案已保留，可以用命令「找回最近的 AI 答案」拿回来", "The request's place changed; the AI answer is kept: get it back with the command \"Bring back the latest AI answer\"") };
}

/** The kept answers as gray text at the cursor, newest first: Tab puts the one shown in, Alt+] shows the next. */
export function keptItems(list: Kept[], pos: number): Suggestion[] {
  if (!list.length) return [{ id: "task-kept-none", from: pos, pos, insert: "", replace: false, math: false, keepHint: true,
    hint: T("没有可以找回的 AI 答案（只保留最近 30 分钟、最多 5 条）", "No AI answer to bring back (only the last 5, for 30 minutes, are kept)") }];
  return list.map((k, i) => {
    const what = k.request ? T(`「${short(k.request)}」的答案`, `the answer to "${short(k.request)}"`) : T("续写的答案", "the answer that went on writing");
    const more = list.length > 1 ? T(`（第 ${i + 1}/${list.length} 条，Alt+] 换一条）`, ` (${i + 1} of ${list.length}, Alt+] for another)`) : "";
    return { id: "task-kept", from: pos, pos, insert: k.answer, replace: false, math: k.math, kept: k.id, aiKind: k.deep ? "deep" as const : "quick" as const,
      hint: T(`找回的 AI 答案：${what}${more}，按 Tab 用它`, `Brought back: ${what}${more}. Tab to use it`) };
  });
}

const short = (s: string) => (s.length > 16 ? s.slice(0, 15) + "…" : s);
