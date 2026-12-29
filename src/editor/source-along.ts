// Under an answer: which earlier rounds went to AI with its question (0.5.5). Said in one line: the ones looked up or
// pinned, and how many of the newest; a press shows every one of them, a press on one goes there. It is what was kept
// when the question was sent, never looked for again.
import { holdsThing } from "../core/thing-text";
import { T } from "../i18n";
import { pressable } from "./source-marks";
import type { RestsRound } from "./source-rows";

/** The rounds of the discussion an answer belongs to: which one an id is (1 = the first; undefined = not there any more), is it pinned, what was asked in it, and going there. */
export interface NamedRound { n: number; pin: boolean; ask: string; go(): void }
export type RoundsGo = (id: string) => NamedRound | undefined;
/** 「第 7 轮」, to press. */
export function toRound(el: HTMLElement, r: NamedRound) { pressable(el.createSpan({ cls: "tl-talk-link", text: T(`第 ${r.n} 轮`, `round ${r.n}`) }), () => r.go()); }

const named = (ids: readonly string[] | undefined, rounds: RoundsGo) => (ids ?? []).map(id => rounds(id)).filter(x => x !== undefined).sort((a, b) => a.n - b.n);

/** How many of them are the newest ones, one after the other without a hole (looked up or pinned ones apart). */
function newest(all: readonly NamedRound[], more: readonly NamedRound[]): number {
  const plain = all.filter(x => !more.some(m => m.n === x.n));
  let k = 0;
  while (k < plain.length && plain[plain.length - 1 - k].n === plain[plain.length - 1].n - k) k++;
  return k;
}

/** 「带上了 第 4 轮（固定）、第 7 轮和最近 5 轮 · 看全部」. For a table or a drawing: that one, and how many of your requests. */
export function wentAlong(r: RestsRound, rounds: RoundsGo, line: () => HTMLElement) {
  const all = named(r.along, rounds), more = named(r.brought, rounds);
  if (!r.rules && !more.length) return;
  const el = line();
  if (r.rules) {
    const it = holdsThing(r.answer, "table") ? T("现在这张表", "the table as it stands now") : holdsThing(r.answer, "drawing") ? T("现在这张图", "the drawing as it stands now") : T("现在这一份", "it as it stands now");
    el.appendText(T(`带上了：${it}、你提过的 ${r.rules} 条要求`, `Went along: ${it}, and ${r.rules} earlier request${r.rules > 1 ? "s" : ""} of yours`));
  } else {
    el.appendText(T("带上了 ", "Went along: "));
    more.forEach((x, i) => { if (i) el.appendText(T("、", ", ")); toRound(el, x); if (x.pin) el.appendText(T("（固定）", " (pinned)")); });
    const last = newest(all, more);
    if (last) el.appendText(T(`和最近 ${last} 轮`, ` and the last ${last}`));
  }
  const words = named(r.lines, rounds);
  if (all.length) whole(el, [...all, ...words].sort((a, b) => a.n - b.n), (r.along?.length ?? 0) + (r.lines?.length ?? 0) - all.length - words.length, words);
}

/** Every round that went along, one line each, shown and put away by a press. */
function whole(el: HTMLElement, all: readonly NamedRound[], lost: number, words: readonly NamedRound[]) {
  const label = (open: boolean) => (open ? T("收起", "Hide") : T("看全部", "Show all")), link = el.createSpan({ cls: "tl-talk-link tl-src-all", text: label(false), attr: { "aria-expanded": "false" } });
  let list: HTMLElement | undefined;
  pressable(link, () => {
    const open = !list;
    if (list) { list.remove(); list = undefined; } else {
      list = createDiv({ cls: "tl-src-rounds" });
      for (const x of all) { const row = list.createDiv(); toRound(row, x); row.createSpan({ cls: "tl-src-ask", text: x.ask + (x.pin ? T("（固定）", " (pinned)") : words.includes(x) ? T("（只带了你这句话）", " (only your words)") : "") }); }
      if (lost) list.createDiv({ cls: "tl-src-ask", text: T(`还有 ${lost} 轮已经不在了`, `${lost} more, not there any more`) });
      el.parentElement?.after(list);
    }
    link.setText(label(open));
    link.setAttribute("aria-expanded", String(open));
  });
}
