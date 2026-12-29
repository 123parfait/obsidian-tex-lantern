// A long discussion in its box (0.5.5): the first question stands on top (what all of it is about), then the
// rounds you pinned, then one line 「▸ 展开其余 N 轮讨论」 for the ones in between, then the last few. A press on the line shows them (the box does not grow: its conversation scrolls), a
// press again puts them away. Only what is seen changes, never what goes to AI. Also here: 固定 itself, and going to a
// round that is named somewhere (「第 7 轮」). In a tab every round has its place anyway (talk-rounds.ts openInTab).
import { setIcon } from "obsidian";
import { askedAgain, roundCount, roundNo } from "../discuss/round-count";
import type { RoundsGo } from "./source-along";
import { T } from "../i18n";
import type { TalkView } from "../services/task-talks";
import { say } from "./talk-ask";
import { tap } from "./talk-block";
import { type Ctx, oneLine } from "./talk-rounds-live";

/** The last few that always show; from this many rounds on, the ones in between fold. */
const LAST = 3, FROM = 6;

/** Discussions whose middle you opened. */
const opened = new Set<number>();

export interface Folding { top: number[]; middle: number[]; last: number[] }
/** Which rounds stand where, by their place (null = all of them simply one after the other). */
export function foldingOf(rounds: readonly Pick<TalkView["rounds"][number], "pin" | "request" | "asked">[]): Folding | null {
  if (roundCount(rounds) < FROM) return null;
  const all = rounds.map((_, i) => i), last = all.slice(-LAST), rest = all.slice(0, -LAST), top = rest.filter(i => i === 0 || rounds[i].pin), middle = rest.filter(i => !top.includes(i));
  return middle.length > 1 ? { top, middle, last } : null; // (one alone is no shorter as a line of its own)
}

/** Draws the rounds in their places. The chosen one is never hidden. What is folded away is not drawn at all, and opened it is one line each: an answer (Markdown, formulas, drawings) is only made for the one you choose. */
export function drawFolding(c: Ctx, one: (i: number, into: HTMLElement) => void, redraw: () => void) {
  const { body, talk, v } = c, f = c.dom.hasClass("in-tab") ? null : foldingOf(v.rounds);
  if (!f) { v.rounds.forEach((_, i) => one(i, body)); return; }
  const held = f.middle.some(i => v.rounds[i].shown), open = held || opened.has(talk), n = f.middle.filter(i => !askedAgain(v.rounds, i)).length;
  for (const i of f.top) one(i, body);
  const line = body.createDiv({ cls: "tl-talk-mid" + (open ? " is-open" : ""), text: open ? "▾ " + T(`收起这 ${n} 轮`, `Fold these ${n} rounds`) : "▸ " + T(`展开其余 ${n} 轮讨论`, `Show the other ${n} rounds`), attr: { role: "button", "aria-expanded": String(open) } });
  tap(line, () => {
    if (!open) opened.add(talk);
    else {
      opened.delete(talk);
      // (the chosen round goes back to the last answer, or the line could not fold)
      if (held) { const to = [...f.last].reverse().find(i => !v.rounds[i].asked); if (to !== undefined) { c.host.pick(talk, to); return; } }
    }
    redraw();
  });
  if (open) { const box = body.createDiv({ cls: "tl-talk-midbox" }); for (const i of f.middle) one(i, box); }
  for (const i of f.last) one(i, body);
}

/** To round `i` (0 = the first): shown if it was folded away, brought into sight, lit for a moment. */
export function goToRound(c: Ctx, i: number, redraw: () => void) {
  const find = () => c.body.querySelector<HTMLElement>(`.tl-talk-round[data-i="${i}"]`);
  if (!find()) { opened.add(c.talk); redraw(); }
  const row = find();
  if (!row) return;
  if (c.dom.hasClass("in-tab")) row.scrollIntoView({ block: "center" });
  else c.body.scrollTop += row.getBoundingClientRect().top - c.body.getBoundingClientRect().top - Math.max(0, (c.body.clientHeight - row.offsetHeight) / 2);
  c.body.querySelectorAll(".tl-talk-round.is-found").forEach(x => x.removeClass("is-found"));
  row.addClass("is-found");
  window.setTimeout(() => row.removeClass("is-found"), 2500);
}

/** For what is said under an answer (source-rows.ts): which round an id is, and going there. */
export const roundsGo = (c: Ctx, redraw: () => void): RoundsGo => id => {
  const i = c.v.rounds.findIndex(r => r.id === id);
  return i < 0 ? undefined : { n: roundNo(c.v.rounds, i), pin: !!c.v.rounds[i].pin, ask: oneLine(c.v.rounds[i].request || T("（接着写）", "(go on writing)"), 60), go: () => goToRound(c, i, redraw) };
};

/** 固定 / 取消: this round goes along with every question. */
export function pinRound(c: Pick<Ctx, "dom" | "talk" | "host">, i: number) {
  if (c.host.pin(c.talk, i) === "full") say(c.dom, T("最多固定 3 轮：先取消一轮，再固定这一轮", "At most 3 rounds: unpin one first"));
}
const pinIcon = (el: HTMLElement) => setIcon(el.createSpan({ cls: "tl-talk-pin-i" }), "pin");

/** The button under an answer. */
export function pinButton(c: Pick<Ctx, "dom" | "talk" | "host">, row: HTMLElement, i: number, on: boolean) {
  const b = row.createEl("button", { cls: "tl-talk-keep" + (on ? " is-on" : ""), attr: { "aria-label": on ? T("每次提问都带上这一轮；再点一下取消", "This round goes along with every question; press again to unpin") : T("以后每次提问都带上这一轮", "This round goes along with every question from now on"), "aria-pressed": String(on) } });
  pinIcon(b);
  b.createSpan({ text: on ? T("已固定", "Pinned") : T("固定", "Pin") });
  tap(b, () => pinRound(c, i));
}

/** The small mark on a pinned round that is one line: a press unpins it. */
export function pinTag(c: Ctx, q: HTMLElement, i: number) {
  const tag = q.createSpan({ cls: "tl-talk-tag is-pinned", attr: { role: "button", "aria-label": T("点一下取消固定", "Press to unpin") } });
  pinIcon(tag);
  tag.createSpan({ text: T("已固定", "Pinned") });
  tap(tag, () => pinRound(c, i));
}
