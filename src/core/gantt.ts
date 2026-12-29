// Progress charts (0.5.5 灯笺 ⑨): the bars of a Mermaid gantt and their days, and the same code with some of them moved.
// Only charts whose days can be told for sure are read (days as 2027-03-01, no left-out days): anything else is null
// and stays Obsidian's. Days are counted as whole numbers.

export interface Task {
  name: string;
  /** First day, and the day after the last one. */
  start: number; end: number;
  milestone: boolean;
  /** Its line in the code, and the parts of it. */
  line: number; tags: string[]; id: string; from: string; until: string;
}
export interface Gantt { tasks: Task[]; code: string }

const DAY = 86400000, TAGS = ["active", "done", "crit", "milestone", "vert"];
export const dayOf = (s: string): number | null => {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (!m) return null;
  const t = Date.UTC(+m[1], +m[2] - 1, +m[3]), d = new Date(t);
  return d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? t / DAY : null;
};
export const dayText = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);

/** The day a length from `start` ends; null = not whole days. */
function after(start: number, length: string): number | null {
  const m = /^(\d+)([dwMy])$/.exec(length);
  if (!m) return null;
  const n = +m[1];
  if (m[2] === "d" || m[2] === "w") return start + n * (m[2] === "w" ? 7 : 1);
  const d = new Date(start * DAY);
  return Date.UTC(d.getUTCFullYear() + (m[2] === "y" ? n : 0), d.getUTCMonth() + (m[2] === "M" ? n : 0), d.getUTCDate()) / DAY;
}

const WORD = /^\s*(?:gantt|title\b|dateFormat\b|axisFormat\b|tickInterval\b|todayMarker\b|section\b|weekday\b|accTitle\b|accDescr\b|click\b|%%)/;
const HEAD = /^(?:---\n[\s\S]*?\n---\n)?(?:\s*(?:%%[^\n]*)?\n)*\s*gantt\s*(?:\n|$)/;
export const isGantt = (code: string) => HEAD.test(code);

export function readGantt(code: string): Gantt | null {
  if (!isGantt(code) || /^\s*(?:excludes|includes|inclusiveEndDates|weekend)\b/m.test(code)) return null;
  const lines = code.split("\n"), tasks: Task[] = [], ends = new Map<string, Task>();
  const format = /^\s*dateFormat\s+(.*?)\s*$/m.exec(code)?.[1];
  if (format !== undefined && format !== "YYYY-MM-DD") return null;
  for (let i = lines.findIndex(l => /^\s*gantt\s*$/.test(l)) + 1; i < lines.length; i++) {
    const l = lines[i], cut = l.indexOf(":");
    if (!l.trim() || WORD.test(l)) continue;
    if (cut < 0 || !l.slice(0, cut).trim()) return null;
    const parts = l.slice(cut + 1).split(",").map(p => p.trim()), tags: string[] = [];
    while (parts.length && TAGS.includes(parts[0])) tags.push(parts.shift()!);
    if (!parts.length || parts.length > 3) return null;
    const until = parts.pop()!, from = parts.pop() ?? "", id = parts.pop() ?? "", prev = tasks[tasks.length - 1];
    let start: number | null;
    if (!from) start = prev ? prev.end : null;
    else if (/^after\s/.test(from)) {
      const of = from.split(/\s+/).slice(1).map(x => ends.get(x));
      start = of.length && of.every(Boolean) ? Math.max(...of.map(t => t!.end)) : null;
    } else start = dayOf(from);
    const end = start === null ? null : dayOf(until) ?? after(start, until);
    if (start === null || end === null || end < start) return null;
    const t: Task = { name: l.slice(0, cut).trim(), start, end, milestone: tags.includes("milestone"), line: i, tags, id, from, until };
    tasks.push(t);
    if (id) ends.set(id, t);
  }
  return tasks.length ? { tasks, code } : null;
}

/** Its line with new days: the end stays a length if it was one, the start becomes a day. */
function lineOf(old: string, t: Task, start: number, end: number): string {
  const until = dayOf(t.until) !== null ? dayText(end) : `${end - start}d`;
  const same = end - start === t.end - t.start && dayOf(t.until) === null;
  return `${old.slice(0, old.indexOf(":") + 1)}${[...t.tags, ...(t.id ? [t.id] : []), dayText(start), same ? t.until : until].join(", ")}`;
}

/**
 * The code with these bars (by their place in the list) on new days and every other bar exactly where it was: one that
 * says "after" a moved bar gets its own day, or it would move along.
 */
export function setDays(g: Gantt, to: ReadonlyMap<number, readonly [number, number]>): string {
  const want = g.tasks.map((t, i) => to.get(i) ?? [t.start, t.end] as const), lines = g.code.split("\n");
  for (let i = 0; i < want.length; i++) {
    const now = readGantt(lines.join("\n"))?.tasks[i], t = g.tasks[i];
    if (now && now.start === want[i][0] && now.end === want[i][1]) continue;
    lines[t.line] = lineOf(lines[t.line], t, want[i][0], want[i][1]);
  }
  return lines.join("\n");
}

/** The bars that come after bar `i`: starting on or after the day it ended. */
export const later = (g: Gantt, i: number) => g.tasks.flatMap((t, k) => (k !== i && t.start >= g.tasks[i].end ? [k] : []));

/** Bar `i` on new days, and the later ones moved as many days as its end moved. */
export function moveWithLater(g: Gantt, i: number, start: number, end: number): string {
  const by = end - g.tasks[i].end, to = new Map<number, [number, number]>([[i, [start, end]]]);
  for (const k of later(g, i)) to.set(k, [g.tasks[k].start + by, g.tasks[k].end + by]);
  return setDays(g, to);
}

/** Bar `i` with another name (":" and "#" and ";" would break the code). */
export function setTaskName(g: Gantt, i: number, name: string): string {
  const lines = g.code.split("\n"), l = lines[g.tasks[i].line], words = name.replace(/[:#;\n]+/g, " ").replace(/\s+/g, " ").trim();
  if (!words || WORD.test(words)) return g.code;
  lines[g.tasks[i].line] = /^\s*/.exec(l)![0] + words + " " + l.slice(l.indexOf(":"));
  return lines.join("\n");
}

/** The code without bar `i`; the others stay on their days. null = it is the last one. */
export function removeTask(g: Gantt, i: number): string | null {
  if (g.tasks.length < 2) return null;
  const pinned = g.code.split("\n");
  // whoever counted from it (after it, or simply next) gets a day of its own first
  const id = g.tasks[i].id;
  g.tasks.forEach((t, k) => { if (t.from ? !!id && /^after\s/.test(t.from) && t.from.split(/\s+/).includes(id) : k === i + 1) pinned[t.line] = lineOf(pinned[t.line], t, t.start, t.end); });
  pinned.splice(g.tasks[i].line, 1);
  return pinned.join("\n");
}
