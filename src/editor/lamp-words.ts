// What stands beside a 灯痕 (0.5.5, user 12-28: with many lanterns in a note nobody could tell which one thinks about
// what, nor which to click): the question it is about, and in one word how far it is. A tinted ground means it waits for
// your click: green = ready, orange = failed. At work = purple words with no ground, so that the breathing lantern is
// seen. Read = the lantern alone (user 12-25). On a line with no words of yours a lantern alone says nothing at all:
// there the question and 「已读」 stand beside it with no ground, until the answer is in the note (user 12-29). The
// colours are in styles/48-lamps.css.
import { T } from "../i18n";
import type { Lamp, LampKind } from "./lamps";

/** The words for a state (pointing at the mark, a screen reader, the line of a request). */
export function lampWord(kind: LampKind): string {
  switch (kind) {
    case "think": return T("正在想…", "thinking…");
    case "fresh": return T("好了，还没看", "ready, not read yet");
    case "kept": return T("看过，还没放进正文", "read, not in the note yet");
    case "read": return T("已读", "read");
    case "fail": return T("没成功，点开重试", "failed, open it to try again");
    case "stop": return T("已停止", "stopped");
  }
}

/** The states that say so beside their lantern, what most wants you first. */
const SAID = ["fresh", "fail", "think", "kept"] as const;
type SaidKind = (typeof SAID)[number];
/** What its words say (undefined = it stands there without). */
const saidOf = (l: Lamp): SaidKind | undefined => (l.kind === "kept" && !l.alone ? undefined : SAID.find(k => k === l.kind));
const word = (k: SaidKind) => k === "fresh" ? T("好了", "ready") : k === "fail" ? T("没成功", "failed") : k === "kept" ? T("已读", "read") : T("正在想", "thinking");
const words = (k: SaidKind, n: number) => k === "fresh" ? T(`${n} 个好了`, `${n} ready`) : k === "fail" ? T(`${n} 个没成功`, `${n} failed`) : k === "kept" ? T(`${n} 个已读`, `${n} read`) : T(`${n} 个正在想`, `${n} thinking`);

/** The state a group's lantern shows: the one that most wants you (new, failed, working, not used, stopped, read). */
export function groupKind(lamps: readonly Lamp[]): LampKind {
  const order: LampKind[] = [...SAID, "stop", "read"];
  return order.find(k => lamps.some(l => l.kind === k)) ?? "read";
}

/** What it is about now: the question being answered (or answered last), else what the discussion began with. */
export const askedNow = (l: Lamp) => l.now?.trim() || l.request;
/** It says so itself somewhere else: in its tab, or in its box. */
const silent = (l: Lamp) => !!l.tab || !!l.quiet;

function put(el: HTMLElement, kind: SaidKind): HTMLElement {
  el.classList.add("is-say", `say-${kind}`);
  return el.createSpan({ cls: "tl-lamp-word" });
}

/** 「磨太细为什么会发苦 好了」 beside one lantern (cut by the style when it is long; whole when you point at it). */
export function sayLamp(el: HTMLElement, l: Lamp) {
  const kind = silent(l) ? undefined : saidOf(l);
  if (!kind) return;
  const at = put(el, kind), asked = askedNow(l).replace(/\s+/g, " ").trim();
  if (asked) at.createSpan({ cls: "tl-lamp-ask", text: asked.slice(0, 80) });
  at.createSpan({ cls: `tl-lamp-is of-${kind}`, text: word(kind) });
}

/** 「1 个好了 2 个正在想」 beside the lantern of a group. */
export function sayGroup(el: HTMLElement, lamps: readonly Lamp[]) {
  const said = lamps.filter(l => !silent(l)), there = SAID.filter(k => said.some(l => saidOf(l) === k));
  if (!there.length) return;
  const at = put(el, there[0]);
  for (const k of there) at.createSpan({ cls: `tl-lamp-is of-${k}`, text: words(k, said.filter(l => saidOf(l) === k).length) });
}
