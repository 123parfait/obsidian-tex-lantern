// How a table or a drawing came to be (0.5.5 灯笺 6), read from the records of what AI wrote (discuss/adopt-format.ts):
// those whose words stand in it now, and the steps each of them keeps of what was there before. Nothing of it is in the
// note, and nothing is kept that the records do not keep already (「记录 AI 写入的内容」 off: only this discussion's).
import type { EditorState, Transaction } from "@codemirror/state";
import { type AdoptStep, type KeptAdopt, STEPS } from "../discuss/adopt-format";
import { anchorsIn } from "../editor/anchor-field";
import type { EditorView } from "@codemirror/view";
import { anchorTalk, talkAnchors } from "../editor/talk-anchors";
import { type Thing, type ThingStep, thingIn } from "../editor/thing";
import { TRACE } from "../editor/trace-mark";
import { relinkAt } from "./task-revive";
import type { TaskService } from "./task-service";

interface Records { adopt(id: string): KeptAdopt | undefined }

/** The steps of one thing, the oldest first. */
export function stepsOf(records: Records, state: EditorState, thing: Thing): AdoptStep[] {
  const all = new Map<string, AdoptStep>();
  for (const a of anchorsIn(state).values()) {
    if (!a.id.startsWith(TRACE) || !a.parts.some(([x, y]) => x < thing.to && y > thing.from)) continue;
    const r = records.adopt(a.id.slice(TRACE.length));
    if (!r) continue;
    const own: AdoptStep = { at: r.at, kind: r.did ? "rewrite" : r.kind, request: r.request, ...(r.did ? { did: r.did } : {}) };
    for (const s of [...(r.past ?? []), own]) all.set(`${s.at} ${s.request}`, s);
  }
  return [...all.values()].sort((a, b) => a.at - b.at).slice(-STEPS);
}

/** AI writes over a thing: the steps it had (its old words, and their records, may go with this). */
export function stepsOver(records: Records, tr: Transaction): AdoptStep[] {
  const all = new Map<number, AdoptStep>();
  tr.changes.iterChangedRanges((from, to) => {
    const thing = to > from ? thingIn(tr.startState.doc, from, to) : null;
    for (const s of thing ? stepsOf(records, tr.startState, thing) : []) all.set(s.at, s);
  });
  return [...all.values()].sort((a, b) => a.at - b.at).slice(-STEPS);
}

/** What the box of a discussion shows: the steps of its thing, or its own questions when nothing was recorded. */
export function stepsFor(t: TaskService, state: EditorState, talk: number): { thing: Thing; steps: ThingStep[] } | null {
  const a = state.field(talkAnchors, false)?.find(x => x.talk === talk), thing = a && thingIn(state.doc, a.from, a.to);
  if (!thing) return null;
  const steps: ThingStep[] = stepsOf(t.history.store, state, thing);
  return { thing, steps: steps.length ? steps : (t.talks.get(talk)?.rounds ?? []).filter(r => r.taken).map(r => ({ kind: "insert", request: r.request })) };
}

/**
 * A note opened again: a table or drawing AI changed is not word for word any answer (it was built from yours), so its
 * discussion is not found by that answer. The record of what AI wrote stands in it for sure: its newest discussion is
 * reached from there again. One you took off its place (取消关联) stays off.
 */
export function relinkThings(t: TaskService, view: EditorView, noteOf: (v: EditorView) => string) {
  const h = t.history, live = [...anchorsIn(view.state).values()].filter(a => a.id.startsWith(TRACE));
  const recs = live.flatMap(a => { const r = h.store.adopt(a.id.slice(TRACE.length)), p = a.parts[0]; return r?.talk && p ? [{ key: r.talk, at: r.at, from: p[0], to: p[1] }] : []; }).sort((a, b) => b.at - a.at);
  for (const r of recs) {
    const thing = thingIn(view.state.doc, r.from, r.to), anchors = view.state.field(talkAnchors, false);
    if (!thing || !anchors || anchors.some(a => a.from < thing.to && a.to > thing.from)) continue;
    const on = { from: thing.from, to: thing.to }, talk = h.talkOf(r.key), kept = h.store.get(r.key);
    if (talk !== undefined) { if (t.talks.get(talk) && !anchors.some(a => a.talk === talk) && !t.desk.liveOf(talk)) view.dispatch({ effects: anchorTalk.of({ talk, ...on }) }); }
    else if (kept && !(kept.lost && !kept.place)) relinkAt(view, { history: h, board: () => t.board, talks: t.talks, noteOf, placed: (id, from) => t.places.placed(id, from) }, r.key, on);
  }
}
