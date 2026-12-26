// Holds the current suggestions and draws them.
import { askBoxField } from "./ask-box";
import { StateField } from "@codemirror/state";
import { Decoration, DecorationSet, EditorView } from "@codemirror/view";
import type { GhostCtx } from "../plugin-context";
import { contextKey } from "../learning/habits";
import { Ghost, clearEffect, cycleEffect, ghostShowing, setEffect } from "./state";
import { markTask, openTask, taskChanged, unmarkTask } from "./task-marks";
import { foldTalk, openTalk } from "./talk-ui";
import { targetEffect } from "./sel-guard";
import { GhostWidget, type TaskBox } from "./widget";
import { paintBad } from "./source-marks";
import { type RestsRound, quickLine } from "./source-rows";
import type { SourcesHost } from "../core/source";
import { moreNote } from "./more-note";
import { normalEditor } from "./guard";
import { askedOn } from "../context/request-line";
import { SENDS as SENDS_REQUEST } from "./send-line";
import { platform } from "../platform";
import { Suggestion, baseSure } from "../core";
import type { Transaction } from "@codemirror/state";

/** Gray text that sends a request when taken (on phones it gets a button for that, there is no Tab). */
const SENDS = SENDS_REQUEST;
/** Gray text of a request being started that Esc leaves (on phones it gets the ✕ button for that). */
const LEAVES = ["ask-here", "sel-hold"];

/** Below this, a suggestion waits for a short pause in typing before it shows (editor/watcher.ts shows it then):
 *  a bare word like "表格" at the start of a sentence, the lone "$" tip. Sure ones show at once. */
export const LATE_SURE = 50;
/** The light tip on an empty line (watcher.ts). */
export const TIP = "idle-tip";
/** How long that pause is. */
export const LATE_MS = 350;
/** Shows at once (true), or waits for a pause in typing. */
export const showsAtOnce = (items: Suggestion[]) => !items.length || baseSure(items[0]) >= LATE_SURE;

/**
 * You typed exactly the start of the gray text: the rest stays where it is (no flicker, nothing recomputed), the way
 * Copilot does it. Null when the typing was anything else.
 */
export function typedThrough(g: Ghost | null, tr: Transaction): Ghost | null {
  if (!g) return null;
  const s = g.items[g.index];
  if (!s || s.replace || !s.insert || s.insert.startsWith("§") || s.to) return null;
  let typed: string | null = null, at = -1, n = 0;
  tr.changes.iterChanges((fromA, toA, _fromB, _toB, text) => { n++; if (fromA === toA) { at = fromA; typed = text.toString(); } });
  if (n !== 1 || at !== s.pos || !typed) return null;
  const t: string = typed;
  const lead = s.insert.split("§")[0];
  if (!lead.startsWith(t) || s.insert.length === t.length) return null;
  const rest = s.insert.slice(t.length);
  if (!rest.replace(/§/g, "")) return null; // nothing left to put in
  return { ...g, items: [{ ...s, insert: rest, from: s.from + t.length, pos: s.pos + t.length }], index: 0 };
}

export function makeGhostField(plugin: GhostCtx) {
  return StateField.define<Ghost | null>({
    create: () => null,
    update(value, tr) {
      if (tr.effects.some(e => e.is(clearEffect))) return null;
      if (!plugin.settings.enabled || !normalEditor(tr.state)) return null;
      // The request box is open: you write there. A tip that stood on the line goes, none comes (iPhone 12-23)
      if (value?.items[0]?.id === TIP && tr.state.field(askBoxField, false)) value = null;
      for (const e of tr.effects) if (e.is(setEffect)) return e.value;
      // The cursor is on the request of an AI task: its state, or its answer, is what shows there
      if (plugin.taskGhost && (tr.docChanged || tr.selection || tr.effects.some(e => e.is(taskChanged) || e.is(markTask) || e.is(unmarkTask) || e.is(openTask) || e.is(targetEffect) || e.is(openTalk) || e.is(foldTalk)))) {
        const task = plugin.taskGhost(tr.state);
        if (task) return task;
        if (value?.items[0]?.task !== undefined) value = null; // that task is gone, or the cursor left it
      }
      // While an input method is still composing (pinyin), stay out of the way; watcher.ts computes on compositionend
      if (tr.isUserEvent("input.type.compose")) return null;
      // Typing, or Backspace (changed your mind: "$123$" back to "$" gets the same hint as typing "$"), or any delete
      // inside a ";;request" (it changed, so say again what Tab does now)
      const head = tr.state.selection.main.head, lineAt = tr.state.doc.lineAt(head);
      const askEdit = tr.isUserEvent("delete") && !!askedOn(lineAt.text.slice(0, head - lineAt.from), plugin.settings.askTrigger);
      if (tr.docChanged && (tr.isUserEvent("input.type") || tr.isUserEvent("delete.backward") || askEdit) && tr.state.selection.main.empty) {
        const through = tr.isUserEvent("input.type") ? typedThrough(value, tr) : null;
        if (through) return through;
        const items = plugin.compute(tr.state);
        // Typing on (not on phones, where a pause decides anyway): the less sure ones wait for a pause (watcher.ts)
        if (tr.isUserEvent("input.type") && !platform.touch && !showsAtOnce(items)) return null;
        const line = tr.state.doc.lineAt(tr.state.selection.main.head);
        return items.length ? { items, index: 0, key: contextKey(line.text.slice(0, tr.state.selection.main.head - line.from)) } : null;
      }
      // The cursor reported where it already was (iOS does, right after a word went in): nothing moved
      if (tr.docChanged || (tr.selection && !tr.selection.eq(tr.startState.selection))) return null;
      for (const e of tr.effects)
        if (e.is(cycleEffect) && value)
          value = { ...value, index: (value.index + e.value + value.items.length) % value.items.length };
      return value;
    },
    provide: f => [ghostShowing.compute([f], st => (st.field(f)?.items[0]?.id ?? TIP) !== TIP), EditorView.decorations.from(f, (g): DecorationSet => {
      const w = g && ghostWidget(plugin, g);
      if (!w) return Decoration.none;
      const s = g.items[g.index];
      // Text after the cursor that Tab will replace (e.g. "sqrt3" after a new $) is struck through
      const replaced = s.to && s.to > s.pos && (w.text || s.task === undefined) ? [Decoration.mark({ class: "tl-will-replace" }).range(s.pos, s.to)] : [];
      return Decoration.set([...replaced, Decoration.widget({ widget: w, side: 1 }).range(s.pos)], true);
    })],
  });
}

/** What a finished answer rests on, for its box: one line, and its numbers found nowhere in orange. */
function restsOf(s: Suggestion, r: RestsRound, from?: SourcesHost): TaskBox["rests"] {
  return { key: `${s.task}/${s.taskUi?.versions?.[0] ?? 1}/${r.answer.length}/${r.sources?.length ?? 0}/${r.marks?.length ?? 0}`, line: () => quickLine(r, from), paint: el => paintBad(el, r) };
}

/** What shows for these suggestions (null = nothing): the gray text with its box, and what its keys or buttons do. */
export function ghostWidget(plugin: GhostCtx, g: Ghost): GhostWidget | null {
  const s = g.items[g.index], shown = plugin.shown(s);
  if (!shown.insert && !shown.hint && !(plugin.settings.showPreview && s.preview && shown.insert)) return null;
  // An AI task: on phones the bar also gets buttons for what the keys do there (close or cancel, try again, other versions)
  const ui = s.taskUi;
  const forTask = s.task === undefined && !SENDS.includes(s.id) && !LEAVES.includes(s.id) ? undefined : { dismiss: (v: EditorView) => { plugin.dismissNow(v); }, run: (v: EditorView, what: "prev" | "next" | "talk") => { plugin.taskDo(v, what); },
    state: s.id, versions: ui?.versions, choices: s.pics !== undefined, ...(ui?.rests ? { rests: restsOf(s, ui.rests, ui.from) } : {}) };
  return new GhostWidget(shown.insert, s.replace, shown.hint, moreNote(g, plugin.settings.learned),
    plugin.settings.showPreview ? s.preview : undefined, v => plugin.acceptNow(v), s.id === "ai-wait" || s.id === "task-run", forTask, s.pos, s.sends ?? "", !!s.reviews, v => { plugin.dismissNow(v); });
}

