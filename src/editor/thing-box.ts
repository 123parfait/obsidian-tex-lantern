// The box of a discussion about a table or a drawing (0.5.5 灯笺 6): first how the thing came to be, one line a step,
//   14:02  你问   三种杯子降温对比，列成表
//   14:06  AI 改  新加 1 列：每分钟降温
// then the line to go on asking. The answer itself is the thing right above, so its text is not repeated: a click on a
// step shows the whole conversation. An answer you did not put in yet shows as always.
import type { EditorView } from "@codemirror/view";
import { T } from "../i18n";
import type { TalkView } from "../services/task-talks";
import type { TalkBlockHost } from "./talk-block";
import { type ThingStep, thingWord } from "./thing";

/** Discussions whose whole conversation you opened. */
const whole = new Set<number>();
const two = (n: number) => String(n).padStart(2, "0");
/** 「14:02」 today, with its day before that. */
export function stepTime(at: number, now = Date.now()): string {
  const d = new Date(at), time = `${two(d.getHours())}:${two(d.getMinutes())}`;
  return d.toDateString() === new Date(now).toDateString() ? time : T(`${d.getMonth() + 1}月${d.getDate()}日 `, d.toLocaleDateString("en", { month: "short", day: "numeric" }) + " ") + time;
}
/** Everything it said is in the note already, and nothing is at work or waits: the conversation can stay folded. */
export const allIn = (v: TalkView) => !v.live && !v.held.length && v.queued === undefined && v.rounds.length > 0 && !v.rounds[v.rounds.length - 1].asked && v.rounds[v.rounds.length - 1].taken;

function step(list: HTMLElement, s: ThingStep) {
  const row = list.createDiv({ cls: "tl-step", attr: s.did && s.request ? { "aria-label": T("你当时说：", "You asked: ") + s.request } : {} });
  if (s.at !== undefined) row.createSpan({ cls: "tl-step-at", text: stepTime(s.at) });
  row.createSpan({ cls: "tl-step-who", text: s.kind === "insert" ? T("你问", "You") : T("AI 改", "AI") });
  row.createSpan({ cls: "tl-step-did", text: (s.kind === "insert" ? s.request : s.did ?? s.request) || T("（接着写）", "(go on writing)") });
}

/** The steps over the conversation of an open box (nothing when it is not about a thing). */
export function stepsIn(dom: HTMLElement, view: EditorView, talk: number, v: TalkView, host: TalkBlockHost) {
  dom.querySelector(".tl-steps")?.remove();
  const got = host.steps?.(view, talk) ?? null, body = dom.querySelector<HTMLElement>(".tl-talk-body");
  dom.toggleClass("has-steps", !!got?.steps.length);
  dom.toggleClass("is-told", !!got?.steps.length && allIn(v) && !whole.has(talk));
  if (!got?.steps.length || !body) return;
  dom.querySelector(".tl-talk-asked-q")?.setText(T(`这个${thingWord(got.thing.kind)}的来历`, `How this ${thingWord(got.thing.kind)} came to be`));
  const list = createDiv({ cls: "tl-steps", attr: { role: "button" } });
  for (const s of got.steps) step(list, s);
  if (allIn(v)) list.addEventListener("pointerdown", e => {
    e.preventDefault(); e.stopPropagation();
    if (!whole.delete(talk)) whole.add(talk);
    dom.toggleClass("is-told", !whole.has(talk));
  });
  body.before(list);
}
/** The keys go into the conversation: it shows. */
export const showWhole = (box: HTMLElement) => box.removeClass("is-told");
