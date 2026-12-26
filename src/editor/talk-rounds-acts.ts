// What you do with a round of a discussion: quote it, copy it, put it into the note, pick in it; and with a follow-up
// that was not sent: try it again, edit it, drop it. Used by the buttons (talk-rounds.ts) and the keys (talk-rounds-keys.ts).
import { talkPlaces } from "./talk-ui";
import { T } from "../i18n";
import { forNote } from "../discuss/to-note";
import { QUOTES_MAX, clipQuote } from "../context/quotes";
import { askState, say } from "./talk-ask";
import { petRun } from "./talk-pet";
import { PickCtx, clearKept } from "./talk-pick";
import { placeWords } from "./panel-dom";
import { type Ctx } from "./talk-rounds-live";

/** Which follow-up that was not sent the keys are on, per discussion (none = they are on the chosen round). */
export const onHeld = new Map<number, number>();

/** Quote: the part goes above the line to ask in, and the cursor into that line. */
export function quote(c: Ctx, text: string) {
  if (!text.trim()) return;
  const list = c.host.quotes.get(c.talk) ?? [], q = clipQuote(text);
  if (list.includes(q)) { /* already there */ } else if (list.length >= QUOTES_MAX) { say(c.dom, T(`最多引用 ${QUOTES_MAX} 段：先点 × 去掉一段`, `At most ${QUOTES_MAX} parts: remove one with × first`)); return; }
  else c.host.quotes.set(c.talk, [...list, q]);
  askState(c.dom, c.talk, c.v, c.host);
  c.dom.querySelector<HTMLElement>(".tl-talk-input")?.focus();
}
export const copy = (text: string) => void navigator.clipboard?.writeText(text);

/** Put into note: round `i`, or only `text` out of it. Said in a few words when it cannot go in right now. */
export function insert(c: Ctx, i: number, text?: string) {
  const answer = c.v.rounds[i]?.answer ?? "";
  // From the half-screen sheet of a phone you go where it goes in: the cursor behind it, in sight
  const place = c.dom.closest(".tl-dock.is-sheet") ? talkPlaces(c.view.state, id => c.host.talkOf(id)).find(p => p.talk === c.talk) : undefined;
  if (place) c.view.dispatch({ selection: { anchor: place.to } });
  if (petRun(c.view, c.dom, () => c.host.insert(c.view, c.talk, i, text || undefined))) { clearKept(c.talk, answer); return; }
  const busy = c.v.live?.state === "running" || c.v.live?.state === "queued";
  say(c.dom, busy ? T("这一轮还在回答：等它好了，或先停止，再插入", "This discussion is still being answered: wait for it, or stop it, then put in") : "");
}

export function heldDo(c: Ctx, id: number, what: "retry" | "edit" | "drop") {
  const { host, talk, dom } = c;
  if (what === "drop") { host.drop(talk, id); onHeld.delete(talk); return; }
  if (what === "edit") {
    // Only into an empty line: what you are typing is never overwritten
    if (!host.edit(talk, id)) { say(dom, T("输入行里还有字：先发出或清空，再编辑这一句", "Your line is not empty: send or clear it first, then edit this one")); return; }
    onHeld.delete(talk);
    askState(dom, talk, host.view(talk), host);
    dom.querySelector<HTMLElement>(".tl-talk-input")?.focus();
    return;
  }
  const went = host.retry(c.view, talk, id);
  if (went === "sent" || went === "queued") onHeld.delete(talk);
  say(dom, went === "full" ? T("已有一条追问在排队", "One follow-up is waiting already") : went === "off" ? T("这里已关闭 AI", "AI is off here") : "");
}

/** The answer of the chosen round as it is drawn (null = none is open, or AI asked back there). */
export const openAnswer = (body: HTMLElement) => body.querySelector<HTMLElement>(".tl-talk-round.is-picked .tl-talk-a:not(.tl-talk-asked)");

/** Where the box stands in the note (null: it is not in this note's editor, as in a tab). */
export function boxPos(c: Ctx): number | null {
  if (c.dom.hasClass("in-tab") || !c.view.dom.contains(c.dom)) return null;
  try { return c.view.posAtDOM(c.dom); } catch { return null; }
}

/** What picking in this answer works with. */
export function pickCtx(c: Ctx, a: HTMLElement, i: number): PickCtx {
  const pos = boxPos(c), answer = c.v.rounds[i]?.answer ?? "";
  return { dom: c.dom, body: c.body, a, talk: c.talk, answer, insert: text => insert(c, i, text), quote: text => quote(c, text), copy: text => copy(forNote(text, c.v.rounds[i] ?? { answer })), say: text => say(c.dom, text),
    ...(pos === null ? {} : { where: placeWords(c.view.state, pos) }) };
}
