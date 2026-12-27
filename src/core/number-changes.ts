// Which numbers and units of your own text a rewrite takes away, brings in or moves (user 12-26: 千万不能擅自改内容).
// The same amount written another way is no change (2 分 30 秒 = 150 秒), and neither is a number you asked for
// ("把 90 改成 85"). Pure.
import { type Num, bareNumbers, numbersIn, sameNumber, turnedInto } from "./numbers";
import { unitsNamed } from "./named-units";
import { UNIT, convert, everyIn, everyWord, powers, unitOf, withEach } from "./units";

/** gone = only in the old text, came = only in the new one, moved = all there, in another order. */
export interface NumberChanges { gone: string[]; came: string[]; moved: boolean }

/** A number, and every "每…" its sentence has that is said of no other number there ("每公斤 10 元，运费 2 元": 2 元 is not each 公斤). */
interface Said extends Num { near: string[] }

/** Every number of a text, also one with no unit, in the order they stand. */
function all(text: string): Said[] {
  const out = numbersIn(text, { words: true });
  for (const n of bareNumbers(text)) if (!out.some(x => n.from < x.to && x.from < n.to)) out.push(n);
  const ends = [...text.matchAll(/[。；;!?！？\n]/g)].map(m => m.index), known = new Map<number, string[]>(), of = new Map<string, number>();
  let k = 0;
  return out.sort((a, b) => a.from - b.from).map(n => {
    while (k < ends.length && ends[k] < n.from) k++;
    if (!known.has(k)) known.set(k, everyIn(text.slice(k ? ends[k - 1] + 1 : 0, ends[k])));
    const own = spans(n), at = k;
    for (const e of own) of.set(at + e, (of.get(at + e) ?? 0) + 1);
    return { n, own, at };
  }).map(({ n, own, at }) => ({ ...n, near: known.get(at)!.filter(e => (of.get(at + e) ?? 0) <= (own.includes(e) ? 1 : 0)) }));
}
/** Every number of a text, in the order they stand. */
export const numbersOf = (text: string): Num[] => all(text);
const alike = (a: Num, b: Num) => (sameNumber(a, b) && sameNumber(b, a)) || turnedInto(a, b) || turnedInto(b, a);

/** All a number is said of, in words or in its unit ("每公斤 10 元", "10 元/公斤" → kg). */
const spans = (n: Num) => [...new Set([...(n.each ?? []), ...[...powers(n.unit ?? "")].filter(([, p]) => p < 0).map(([u]) => u)])];
/**
 * Are they said of the same: 每公斤 10 元 is not 每斤 10 元, and 60 km is not 每小时 60 km? A "每天" that only stands further
 * off in the sentence now is still there, and 每分钟 3000 转 is 3000 rpm.
 */
function together(a: Said, b: Said): boolean {
  const x = spans(a), y = spans(b);
  const has = (e: string, l: string[], n: Said) => l.includes(e) || n.near.includes(e) || !!n.ones?.includes(e); // (一袋 500 g, 每袋 500 g)
  if (x.every(e => has(e, y, b)) && y.every(e => has(e, x, a))) return true;
  const v = convert(b.value, withEach(b.unit ?? "", y), withEach(a.unit ?? "", x));
  return v !== null && Math.abs(v - a.value) <= Math.max(1e-9 * Math.abs(v), a.step === 1 && Number.isInteger(v) ? 0 : a.step / 2);
}
const same = (a: Said, b: Said) => alike(a, b) && together(a, b);
/** Written the same, with the same unit (a 5 under "质量（mg）" is none under "质量（g）"), and said of the same. */
const asIs = (a: Said, b: Said) => a.text === b.text && a.unit === b.unit && together(a, b);

/** How many numbers the two have in common in the same order. */
function inOrder(a: readonly Said[], b: readonly Said[]): number {
  if (a.length * b.length > 1e6) return a.length; // (past a thousand numbers the order is not looked at)
  let row = new Array<number>(b.length + 1).fill(0);
  for (const x of a) { const next = [0]; b.forEach((y, j) => next.push(asIs(x, y) || same(x, y) ? row[j] + 1 : Math.max(row[j + 1], next[j]))); row = next; }
  return row[b.length];
}

/** Every number is as it was, only a "每天" is a "每周" now, away from the numbers it is about: in a table, its head, "每天 3000". */
function everySwapped(old: string, neu: string, was: readonly Said[], now: readonly Said[], asked: readonly string[]): { gone: string[]; came: string[] } {
  const a = everyWord(old), b = everyWord(neu), said = new Set([...was, ...now].flatMap(spans));
  const gone = [...a].filter(([e]) => !b.has(e) && !said.has(e)), came = [...b].filter(([e]) => !a.has(e) && !said.has(e) && !asked.includes(e));
  return gone.length && came.length ? { gone: gone.map(([, w]) => w), came: came.map(([, w]) => w) } : { gone: [], came: [] };
}

const CELL_UNIT = new RegExp(`[（(\\[]\\s*(${UNIT})\\s*[）)\\]]|[/／,，]\\s*(${UNIT})\\s*$`, "giu");
/**
 * What the cells of a table say of the numbers in others: the unit in a head ("质量（mg）") and every "每天", for a whole
 * row or column. Taken in the order they stand, so two that change places are seen. `units` = are the numbers themselves
 * all as they were? Else a head in g over numbers worked out in g is right, and each number has been looked at with its unit.
 */
function tableSigns(old: string, neu: string, asked: string, units: boolean): NumberChanges {
  const word = new Map<string, string>(), each = (e: string, w: string) => { word.set("每" + e, w); return "每" + e; };
  const signs = (t: string) => t.split("\n").filter(l => /^\s*\|/.test(l)).flatMap(l => l.split("|")).map(c => c.trim()).flatMap(c => [...(units ? [...c.matchAll(CELL_UNIT)].map(m => unitOf(m[1] ?? m[2])) : []), ...[...everyWord(c)].map(([e, w]) => each(e, w))]);
  const less = (x: string[], y: string[]) => { const l = [...y]; return x.filter(e => { const i = l.indexOf(e); if (i >= 0) l.splice(i, 1); return i < 0; }); }, shown = (l: string[]) => l.map(e => word.get(e) ?? e);
  const a = signs(old), b = signs(neu), gone = less(a, b), came = less(b, a);
  if (!gone.length && !came.length) return { gone, came, moved: a.join() !== b.join() };
  const wanted = came.filter(e => !asked.includes(word.get(e) ?? e));
  return gone.length && wanted.length ? { gone: shown(gone), came: shown(wanted), moved: false } : { gone: [], came: [], moved: false };
}

/**
 * Only the unit was changed, not the number with it ("18 g" → "18 mg"): how it stood before, and how much that is in the
 * new unit. undefined = it is no such slip. `old` = the numbers of the text that was changed.
 */
export function unitSlip(n: Num, old: readonly Num[]): [was: string, right: string] | undefined {
  for (const x of old) {
    const right = x.unit && n.unit && x.unit !== n.unit && x.value === n.value ? convert(x.value, x.unit, n.unit) : null;
    if (right !== null && Math.abs(right - n.value) > 1e-9 * Math.abs(n.value)) return [x.text, n.text.replace(/^[-+\d.,\s]*\d/, String(Number(right.toPrecision(10))))];
  }
  return undefined;
}

/** null = every number is as it was. asked = what you typed: numbers in it are wanted. */
export function numberChanges(old: string, neu: string, asked = ""): NumberChanges | null {
  const was = all(old), now = all(neu), wanted = all(asked), left = [...now], gone: Said[] = [], every = everyIn(asked), had = everyIn(old);
  for (const n of was) {
    const exact = left.findIndex(x => asIs(x, n)), i = exact >= 0 ? exact : left.findIndex(x => same(n, x));
    if (i < 0) gone.push(n); else left.splice(i, 1);
  }
  // "改成每斤" where no 每斤 was, "把每公斤改成每斤", "改成每斤 10 元": you asked for that ("每单的写清楚" of one that was there is no such wish)
  const swapped = (n: Said) => left.some(x => x.text === n.text && gone.some(o => o.text === n.text && spans(x).some(e => every.includes(e)) && (wanted.some(w => same(x, w)) || spans(x).every(e => !had.includes(e) || spans(o).includes(e)) || [...spans(x), ...spans(o)].every(e => every.includes(e)))));
  // "将g改成mg": 18 g, now 18 mg. You named that unit, so nothing changed unasked (user 12-27)
  const named = unitsNamed(asked), resigned = (n: Said) => [left, gone].some(l => l.includes(n)) && left.some(x => named.has(x.unit ?? "") && gone.some(o => (n === x || n === o) && o.value === x.value && o.unit !== x.unit));
  const label = (n: Said, others: readonly Said[]) => {
    const twin = others.find(x => x.text === n.text);
    return n.text.trim() + (twin && n.unit && n.unit !== twin.unit && /\d\s*$/.test(n.text) ? " " + n.unit : "") + (twin && n.each ? "/" + n.each.join("·") : "");
  }; // 100 g/s, now 100 g/min
  const unasked = (l: Said[]) => [...new Set(l.filter(n => !swapped(n) && !resigned(n) && !wanted.some(w => (w.each || !n.each ? same(n, w) : alike(n, w)) || (w.unit === undefined && w.value === n.value))).map(n => label(n, l === gone ? left : gone)))];
  const r = { gone: unasked(gone), came: unasked(left), moved: inOrder(was, now) < was.length - gone.length };
  if (!r.gone.length && !r.came.length) {
    // (a number you asked for is let through for how much it is, not for what it is said of now)
    const rest = (l: readonly Said[], off: readonly Said[]) => l.filter(n => !off.includes(n)), texts = (l: readonly Said[]) => l.map(n => n.text).sort().join();
    const e = everySwapped(old, neu, rest(was, gone), rest(now, left), every), t = tableSigns(old, neu, asked, texts(was) === texts(now));
    r.gone.push(...new Set([...e.gone, ...t.gone]));
    r.came.push(...new Set([...e.came, ...t.came]));
    r.moved ||= t.moved;
  }
  return r.gone.length || r.came.length || r.moved ? r : null;
}
