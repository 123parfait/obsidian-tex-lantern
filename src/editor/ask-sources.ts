// 「资料范围：11 篇 ⌄ 仅发送相关段落」 (user 12-29: a button for every paper stood in several rows, and the line below
// them spoke of others still). What is looked in by itself is ONE line however many there are; a press opens the list
// right under it, where a press takes one out for this question. What you put on yourself (📎, a file dragged in, a note
// the question names) is not in here: it keeps its own tag (ask-found.ts).
//   ← → from chip to chip as before; Enter opens and closes; in the list ↑ ↓ go from row to row, Enter takes one out or
//   back, Esc closes the list
import { setTooltip } from "obsidian";
import type { FoundPart } from "../context/find-parts";
import { T } from "../i18n";

/** One paper that can be searched: the path of its card, 「Smith 2021」, its title. */
export interface SourceThere { path: string; name: string; title: string }
/** The nearest first; `most` of them are searched. */
export interface SourcesThere { most: number; list: readonly SourceThere[] }

export interface SourceList {
  /** What can be searched now (it depends on the question and the range). */
  there: SourcesThere;
  /** The cards found by themselves, each once. */
  cards: readonly FoundPart[];
  /** Goes the text of this card along? */
  goes(path: string): boolean;
  /** Was it taken out of this question? */
  out(path: string): boolean;
  turn(path: string): void;
  open: boolean;
  setOpen(open: boolean): void;
}

interface Row { path: string; name: string; title: string; on: boolean }
/** The rows, and of how many they are: what is searched, what you took out, and cards whose paper cannot be searched. */
export function sourceRows(o: Pick<SourceList, "there" | "cards" | "goes" | "out">): { rows: Row[]; on: number; all: number; searched: number } {
  const { list, most } = o.there, searched = new Set(list.filter(s => !o.out(s.path)).slice(0, most).map(s => s.path));
  const alone = o.cards.filter(c => !list.some(s => s.path === c.path)).map(c => ({ path: c.path, name: c.name, title: "", on: o.goes(c.path) }));
  const rows = [...list.filter(s => searched.has(s.path) || o.out(s.path)).map(s => ({ ...s, title: s.title === s.name ? "" : s.title, on: searched.has(s.path) })), ...alone];
  return { rows, on: rows.filter(r => r.on).length, all: list.length + alone.length, searched: searched.size };
}

type Button = (el: HTMLElement, cls: string, run: () => void) => HTMLElement;

/** The line, and the list under it when it is open (nothing at all where there are no sources). */
export function drawSources(el: HTMLElement, o: SourceList, button: Button) {
  const { rows, on, all, searched } = sourceRows(o), few = on < all;
  if (!all) return;
  const line = button(el, "tl-found-line", () => o.setOpen(!o.open)), many = (n: number) => T(`${n} 篇`, `${n} paper${n === 1 ? "" : "s"}`);
  line.setAttribute("aria-expanded", String(o.open));
  line.addEventListener("keydown", e => onKey(e, el, o));
  line.createSpan({ text: T("资料范围：", "Sources: ") });
  line.createSpan({ cls: "tl-found-n", text: on ? many(on) : T("没选", "none chosen") });
  line.createSpan({ text: (few ? T(`（共 ${all} 篇）`, ` (of ${all})`) : "") + " ⌄" });
  const cards = o.cards.filter(c => o.goes(c.path)).length;
  setTooltip(line, [searched ? T(`发送后在这台电脑上查 ${searched} 篇的原文，只把有关的段落发给 AI`, `Once sent, the full text of ${many(searched)} is searched on this computer; only the passages that matter go to AI`) : "",
    cards ? T(`${cards} 张资料卡片一起带上`, `${cards} source card${cards === 1 ? " goes" : "s go"} along`) : "", T("点一下，选要查哪几篇", "Click to choose which ones")].filter(Boolean).join("\n"), { placement: "bottom" });
  if (searched) el.createSpan({ cls: "tl-found-few", text: T("仅发送相关段落", "only the passages that matter are sent") });
  if (o.open) list(el, rows, o, button, few && o.there.list.length > o.there.most);
}

function list(el: HTMLElement, rows: readonly Row[], o: SourceList, button: Button, nearest: boolean) {
  const box = el.createDiv({ cls: "tl-found-list" }).createDiv({ cls: "tl-found-box" }), inner = box.createDiv({ cls: "tl-found-rows", attr: { role: "group" } });
  box.addEventListener("keydown", e => onKey(e, el, o));
  for (const r of rows) {
    const b = button(inner, "tl-found-row " + (r.on ? "is-on" : "is-off"), () => o.turn(r.path));
    b.setAttribute("aria-pressed", String(r.on));
    b.createSpan({ cls: "tl-found-sign", text: r.on ? "✓" : "" });
    b.createSpan({ cls: "tl-found-who", text: r.name });
    if (r.title) b.createSpan({ cls: "tl-found-name", text: r.title });
  }
  box.createDiv({ cls: "tl-found-foot", text: (nearest ? T(`每次查和问题最相近的 ${o.there.most} 篇 · `, `The ${o.there.most} nearest to the question are searched · `) : "") + T("越靠前越相关 · 点一下去掉或加回，只影响这次提问", "The nearest first · click to take one out or back, for this question only") });
}

/** ↓ from the line into its rows, ↑ ↓ from row to row, Esc closes the list (the row of words has the other keys). */
function onKey(e: KeyboardEvent, el: HTMLElement, o: SourceList) {
  if (!o.open || e.isComposing) return;
  const all = Array.from(el.querySelectorAll<HTMLElement>(".tl-found-row")), at = all.indexOf(e.target as HTMLElement), line = () => el.querySelector<HTMLElement>(".tl-found-line");
  if (e.key === "ArrowDown") all[Math.min(all.length - 1, at + 1)]?.focus();
  else if (e.key === "ArrowUp" && at >= 0) (all[at - 1] ?? line())?.focus();
  else if (e.key === "Escape") { o.setOpen(false); line()?.focus(); }
  else return;
  e.preventDefault(); e.stopPropagation();
}
