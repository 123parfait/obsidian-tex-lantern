// The answers AI offers with its question (0.5.5 灯笺 ⑪): a click, or its number, and AI goes on with it; 「自己说……」
// goes to the line to type in. Only in the discussion box, nothing of it is in the note.
// Keys as everywhere: ↑ from the empty line to ask in, ↑ ↓ from one to the other, Enter does it, Esc back to the line.
import { splitAsk } from "../context/ask-options";
import { T } from "../i18n";
import type { TalkView } from "../services/task-talks";
import { press } from "./press";
import { say } from "./talk-ask";
import type { Ctx } from "./talk-rounds-live";

/** The question AI waits with, when it has answers to choose from. */
export function openOptions(v: TalkView): string[] {
  const r = v.rounds[v.rounds.length - 1];
  return r?.asked && v.queued === undefined ? splitAsk(r.answer).options : [];
}
const waiting = (v: TalkView) => !v.live || (v.live.state === "ready" && !!v.live.asked);

export function pickOption(c: Pick<Ctx, "host" | "view" | "talk" | "dom">, n: number): boolean {
  const v = c.host.view(c.talk), o = openOptions(v)[n];
  if (!o || !waiting(v)) return false;
  const went = c.host.followUp(c.view, c.talk, o);
  if (went !== "sent" && went !== "queued") say(c.dom, went === "off" ? T("这里已关闭 AI", "AI is off here") : T("现在发不了", "Cannot be sent right now"));
  return true;
}

/** Onto the first of them (false = there are none to choose now). */
export function intoOptions(dom: HTMLElement): boolean {
  const b = dom.querySelector<HTMLElement>(".tl-option:not(:disabled)");
  b?.focus();
  return !!b;
}

export function drawOptions(c: Ctx, row: HTMLElement) {
  const options = openOptions(c.v), free = waiting(c.v);
  if (!options.length) return;
  const list = row.createDiv({ cls: "tl-options" + (free ? "" : " is-sent"), attr: { role: "group" } });
  const toLine = () => c.dom.querySelector<HTMLElement>(".tl-talk-input")?.focus({ preventScroll: true });
  list.addEventListener("keydown", e => {
    if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    const all = Array.from(list.querySelectorAll("button")), at = all.findIndex(b => b === list.ownerDocument.activeElement);
    const by = e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : 0;
    if (by && at + by < 0) c.dom.querySelector<HTMLElement>(".tl-talk-body")?.focus({ preventScroll: true }); // the rounds before
    else if (by && at + by < all.length) all[at + by].focus();
    else if (by || e.key === "Escape" || e.key === "Tab") toLine();
    else return; // Enter and Space are the button's own; a number is picked by talk-rounds-keys.ts
    e.preventDefault(); e.stopPropagation();
  });
  const button = (cls: string, run: () => void) => {
    const b = list.createEl("button", { cls: "tl-option" + cls });
    b.disabled = !free;
    press(b, run); // (and Enter or Space on it)
    // chosen with the keys: they are in the line again, as the buttons are used up
    b.addEventListener("click", e => { e.preventDefault(); e.stopPropagation(); if (e.detail === 0) { toLine(); run(); } });
    return b;
  };
  options.forEach((o, i) => {
    const b = button(!free && c.v.live?.asking === o ? " is-on" : "", () => pickOption(c, i));
    b.createSpan({ cls: "tl-option-n", text: String(i + 1) }); b.createSpan({ text: o });
  });
  if (free) button(" is-own", toLine).setText(T("自己说……", "Say it yourself…"));
}
