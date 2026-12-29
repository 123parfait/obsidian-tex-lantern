// The keys inside an open discussion: through the items of the chosen answer, on into the rounds before and after it,
// then to the follow-ups that were not sent, and back to the line to ask in.
import type { TalkView } from "../services/task-talks";
import { pickItems } from "../tasks/pick";
import { isHelp, typedKey } from "./ime";
import { focusIn } from "./talk-focus";
import { keptCount, pickKey, pickingOf, setPicking } from "./talk-pick";
import { pickOption } from "./talk-options";
import { foldTalk } from "./talk-ui";
import { removeByKey } from "./talk-remove";
import { dropPending, pendingField, setPending } from "./talk-pending";
import { type Ctx } from "./talk-rounds-live";
import { boxPos, heldDo, onHeld, openAnswer, pickCtx } from "./talk-rounds-acts";

const VIM_KEYS: Record<string, string> = { h: "ArrowLeft", j: "ArrowDown", k: "ArrowUp", l: "ArrowRight" };

/** The keys of the conversation (the cursor is in it, not in a text field). */
export function onKey(c: Ctx, e: KeyboardEvent, redraw: (v: TalkView) => void) {
  if (e.isComposing) return; // an input method is still choosing: its keys are not ours
  const { host, talk, dom } = c, v = host.view(talk);
  if (/^[1-4]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey && pickOption(c, +e.key - 1)) { e.preventDefault(); e.stopPropagation(); return; }
  const answers = v.rounds.map((r, i) => (r.asked ? -1 : i)).filter(i => i >= 0), held = v.held.map(h => h.id);
  const cur = onHeld.get(talk), hi = cur === undefined ? -1 : held.indexOf(cur), picked = v.rounds.findIndex(r => r.shown);
  const typed = typedKey(e), plain = !e.ctrlKey && !e.metaKey && !e.altKey;
  // h j k l move like the arrow keys between rounds (in an answer, typing edits the lit sentence)
  const key = (plain && VIM_KEYS[typed]) || typed;
  const toLine = () => dom.querySelector<HTMLElement>(".tl-talk-input")?.focus();
  const eat = () => { e.preventDefault(); e.stopPropagation(); };
  // In an answer: the light goes item by item; past its first or last item the round before or after is next
  const a = hi < 0 && picked >= 0 ? openAnswer(c.body) : null;
  let leave: "up" | "down" | "" = "";
  // The first question failed: nothing here but why, and to try again
  if (!v.rounds.length && !held.length && v.live?.state === "failed" && (key === "Enter" || key === "Escape")) {
    if (key === "Escape") c.view.focus(); else if (!e.repeat) { host.again(talk); window.setTimeout(() => focusIn(dom.ownerDocument.body, talk, "ask"), 0); }
    return eat();
  }
  // ? on a question that was not sent: its keys. Delete anywhere else: a kept sentence is let go, else the discussion
  // itself goes (a window asks first)
  if (hi >= 0 && isHelp(key)) { const line = dom.querySelector<HTMLElement>(".tl-talk-roundkeys"); if (line) line.dataset.all = line.dataset.all === "1" ? "" : "1"; redraw(v); return eat(); }
  if (hi < 0 && key === "Delete") {
    const p = picked < 0 ? null : pickingOf(talk, v.rounds[picked].answer);
    if (a && p?.picked.has(p.at)) pickKey(pickCtx(c, a, picked), e, " ", true); else removeByKey(e, talk, c.view);
    return eat();
  }
  if (a) {
    const answer = v.rounds[picked].answer;
    const pc = pickCtx(c, a, picked);
    if (c.view.state.field(pendingField, false)?.some(p => p.talk === talk)) c.view.dispatch({ effects: dropPending.of(talk) }); // picking again
    // Esc: picking ends; what is kept waits, faint, where it goes (talk-pending.ts) until Tab there or Esc again
    if (key === "Escape" && plain && keptCount(talk, answer) && !dom.querySelector(".tl-talk-basket") && dom.querySelector<HTMLElement>(".tl-talk-roundkeys")?.dataset.all !== "1") {
      const pos = boxPos(c);
      if (pos !== null) {
        // the box folds and you are back in the note, right where it waits
        const to = c.view.state.doc.lineAt(Math.min(pos, c.view.state.doc.length)).to;
        c.view.dispatch({ effects: [setPending.of({ talk, round: picked, answer, pos }), foldTalk.of(talk)], selection: { anchor: to } });
        c.view.focus();
        return eat();
      }
    }
    const did = pickKey(pc, e, typed, plain); // letters edit the lit sentence here (h j k l move only between rounds)
    if (did === "done") return eat();
    if (did === "up" || did === "down") leave = did;
  }
  let done = true;
  if (leave || ((key === "ArrowUp" || key === "ArrowDown") && plain && !e.shiftKey)) {
    const up = leave ? leave === "up" : key === "ArrowUp";
    if (hi >= 0) {
      // Among the ones not sent; above the first of them are the answers again
      const to = hi + (up ? -1 : 1);
      if (to >= 0 && to < held.length) onHeld.set(talk, held[to]); else if (up) onHeld.delete(talk); else { toLine(); }
      redraw(host.view(talk));
    } else {
      const at = answers.indexOf(picked), to = at + (up ? -1 : 1);
      if (to >= 0 && to < answers.length) {
        // Into the next answer at the end you came from
        const next = v.rounds[answers[to]].answer;
        setPicking(talk, next, { at: up ? Math.max(0, pickItems(next).length - 1) : 0, picked: pickingOf(talk, next).picked });
        host.pick(talk, answers[to]);
      }
      else if (!up && held.length) { onHeld.set(talk, held[0]); redraw(v); }
      else if (!up) toLine();
    }
  }
  else if (key === "Escape") { c.body.dispatchEvent(new CustomEvent("tl-pick", { bubbles: true, detail: { what: "esc" } })); toLine(); }
  else if (e.altKey && (key === "[" || key === "]" || e.code === "BracketLeft" || e.code === "BracketRight")) { onHeld.delete(talk); host.pick(talk, key === "[" || e.code === "BracketLeft" ? "prev" : "next"); }
  else if (hi >= 0 && key === "Enter") heldDo(c, held[hi], "retry");
  else if (hi >= 0 && plain && key === "e") heldDo(c, held[hi], "edit");
  else if (hi >= 0 && (key === "Delete" || key === "Backspace")) heldDo(c, held[hi], "drop");
  else if (key === "Tab") toLine();
  else done = false;
  if (done) eat();
}
