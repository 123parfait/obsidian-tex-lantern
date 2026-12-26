// A small record of what went wrong this run (code review 12-22: about 30 errors were dropped without a trace, and
// a user had nothing to send). In memory only, the last 50. It never holds a note's text, a path, or a message that
// could hold one. It keeps where it happened and the error's code (EBUSY, ENOENT, timeout…). The command
// 「复制诊断信息」 copies it (services/diagnostics.ts).
export interface Trouble { at: number; where: string; code: string }

const MAX = 50;
const list: Trouble[] = [];

/** The error's code only: a system code (EBUSY), or a word-like message of ours (timeout, NOT_SIGNED_IN); else its kind. */
export function troubleCode(e: unknown): string {
  const o = (e && typeof e === "object" ? e : { message: e }) as { code?: unknown; name?: unknown; message?: unknown };
  if (typeof o.code === "string" && /^[A-Z0-9_]{2,40}$/.test(o.code)) return o.code;
  if (typeof o.message === "string" && /^[A-Za-z][A-Za-z0-9_-]{1,40}$/.test(o.message)) return o.message;
  if (typeof o.name === "string" && /^[A-Za-z]{2,40}$/.test(o.name)) return o.name;
  return "Error";
}

/** Note that something went wrong at `where` (a short fixed name, never text from a note). */
export function noteTrouble(where: string, e: unknown): void {
  list.push({ at: Date.now(), where, code: troubleCode(e) });
  if (list.length > MAX) list.splice(0, list.length - MAX);
}

/** For a promise whose failure is handled by a fallback: noted, then the fallback value. */
export const noted = <T>(where: string, fallback: T) => (e: unknown): T => { noteTrouble(where, e); return fallback; };

export const troubles = (): readonly Trouble[] => list;
export function clearTroubles() { list.length = 0; }
