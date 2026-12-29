// What a value you gave is a value of, told by the words before it (0.5.5, user 12-26: A 杯 73 ℃ stays right when B 杯 is
// corrected): its names ("红茶", "水温", "ratio") and its label ("A", "乙", "第 2 组"). Two values with other labels, or
// where each has a name the other lacks, are never one and the same. Pure.

/** Words that say nothing about what a number is of. */
const EMPTY = /后面|前面|后续|后来|以后|现在|之前|刚才|刚刚|那个|这个|这里|那里|还是|就是|统一|全部|重新|一下|帮我|我们|数字|数值|大概|大约|左右|今天|昨天|测量|测试|测得|测出|记录|已经|the|and|now|please|with|for|use|set|was|were|is|are|it|to|of|at|in|be|should|make|change[ds]?|about/gi;
/** "太久了", "偏高": how it is, not what it is. */
const HOW = /(?:太|偏|有点|不够|过于)[\u4e00-\u9fff]{1,2}/g;
const JOINT = /[的和把了是在与及或吗呢吧啊也都很就再又还给让被将从到为对按用取定成改测写记量放先要应该错我你他它个这那有约不没]/;
const LABEL = /\b([A-Z])\s?(\d{0,2})(?![A-Za-z\d%‰°])|([甲乙丙丁戊己庚辛])|第\s*([一二三四五六七八九十\d]+)\s*(?:[组个次批号份杯张段泡步轮天件]|(?=[\u4e00-\u9fff]))|(\d+)\s*[号#]|(?:No\.\s*|#)(\d+)/g;

export interface Names { /** 红茶, 水温: whole runs of characters, not cut up. */ runs: string[]; labels: string[] }

export function namesOf(before: string): Names {
  const t = before.slice(-40), labels = [...t.matchAll(LABEL)].map(m => (m[1] ? m[1] + m[2] : m[3] ?? "#" + (m[4] ?? m[5] ?? m[6])));
  const s = t.replace(LABEL, " ").replace(HOW, " ").replace(EMPTY, " ").toLowerCase(), runs = new Set<string>(s.match(/[a-z][a-z_\d]+/g) ?? []);
  for (const run of s.match(/[\u4e00-\u9fff]+/g) ?? []) for (const part of run.split(new RegExp(JOINT.source))) if (part.length > 1) runs.add(part);
  return { runs: [...runs], labels: [...new Set(labels)] };
}

const same = (x: string, y: string) => x === y || (/[\u4e00-\u9fff]/.test(x) && (x.includes(y) || y.includes(x)));
const lacks = (a: readonly string[], b: readonly string[]) => a.filter(x => !b.some(y => same(x, y)));

/** How sure it is that two values are of one thing: "same", "may" (one of them says less, or nothing), "far" (each also says something the other does not), "other". */
export function sameThing(a: Names, b: Names): "same" | "may" | "far" | "other" {
  if (a.labels.length && b.labels.length && !a.labels.some(l => b.labels.includes(l))) return "other";
  const [x, y] = [lacks(a.runs, b.runs), lacks(b.runs, a.runs)], common = x.length < a.runs.length, label = a.labels.some(l => b.labels.includes(l));
  if (x.length && y.length) return common || label ? "far" : "other";
  return (common || label) && !a.labels.length === !b.labels.length ? "same" : "may";
}

/** Named otherwise, with a character in common ("灯距" and "灯离顶端"): perhaps the same thing in other words. */
export const akin = (a: Names, b: Names) => !(a.labels.length && b.labels.length && !a.labels.some(l => b.labels.includes(l))) && a.runs.some(x => [...x].some(c => /[\u4e00-\u9fff]/.test(c) && b.runs.some(y => y.includes(c))));

/** What tells `a` from every one of `others` (nothing: it cannot be told). */
export function tellsApart(a: Names, others: readonly Names[]): Names | null {
  const labels = a.labels.filter(l => others.every(o => o.labels.length && !o.labels.includes(l))), runs = a.runs.filter(r => others.every(o => o.runs.length && !o.runs.some(x => same(r, x))));
  return labels.length || runs.length ? { labels, runs } : null;
}
/** Do these words name it? */
export function names(before: string, it: Names): boolean {
  const n = namesOf(before);
  return it.labels.some(l => n.labels.includes(l)) || it.runs.some(r => before.toLowerCase().includes(r));
}

/** The words that belong to the number at `from`: since the number before it, or, in a row of a table, the whole row up to it. */
export function wordsBefore(text: string, from: number, lastEnd = 0): string {
  const line = text.lastIndexOf("\n", from - 1) + 1, row = text.slice(line, from);
  return /^\s*\|/.test(row) ? row : text.slice(Math.max(line, lastEnd), from);
}
