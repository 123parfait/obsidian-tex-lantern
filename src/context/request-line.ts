// The request line (";;…", ";;;…"): where the trigger stands, the request after it, the rules and how long a request
// may be. Plain text, nothing else: the editor (what to show while you type) and the services (what to send) both read
// a line the same way here. No Obsidian, no editor.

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

/** Add a rule (newest last, no duplicates, at most MAX_RULES). */
export function addRule(rules: string[], rule: string): string[] {
  const out = rules.filter(r => r !== rule);
  out.push(rule);
  return out.slice(-MAX_RULES);
}

/** How many characters are selected, the way people count them (spaces and line breaks left out). */
export const countChars = (text: string) => Array.from(text.replace(/\s/g, "")).length;
