// 待插入 (spec v0.9 「候选与采纳」): what you kept from an answer and did not put in yet waits, faint, at the place it
// goes to. It is never written by itself:
//   after Esc in picking   「待插入 · 已选 3 段 Tab 写入 · Esc 清空」: Tab on that line puts it in (one undo), Esc clears it
//   after a restart        「🏮 上次摘选了 3 段内容 查看预览 放弃」: only buttons; nothing is entered, written or sent
// What is kept lives with the discussion (talk-pick.ts, kept in its record); this field only says where it shows.
// Drawn on screen only: nothing of it is in the note.
import { EditorState, Prec, StateEffect, StateField } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, WidgetType, keymap } from "@codemirror/view";
import { T } from "../i18n";
import { platform } from "../platform";
import { pickItems, pickedText } from "../tasks/pick";
import { editsOf, withEdits } from "./talk-draft";
import { clearKept, drawItem, pickOrder, pickingOf } from "./talk-pick";
import { keptWords } from "./talk-pick-keys";

export interface Pending { talk: number; round: number; answer: string; pos: number; passive?: boolean }
export interface PendingHost { put(view: EditorView, talk: number, round: number, text: string): boolean; open(view: EditorView, talk: number): void }

export const setPending = StateEffect.define<Pending>({ map: (p, m) => ({ ...p, pos: m.mapPos(p.pos, 1) }) });
export const dropPending = StateEffect.define<number>();

/** What is kept in that answer, as it goes in (your edits in place). "" = nothing kept any more. */
export function pendingText(p: Pick<Pending, "talk" | "answer">): string {
  const s = pickingOf(p.talk, p.answer);
  return s.picked.size ? pickedText(withEdits(pickItems(p.answer), editsOf(p.talk, p.answer)), s, pickOrder(p.talk, p.answer)) : "";
}

export const pendingField = StateField.define<readonly Pending[]>({
  create: () => [],
  update(list, tr) {
    let out = tr.docChanged ? list.map(p => ({ ...p, pos: tr.changes.mapPos(p.pos, 1) })) : list;
    for (const e of tr.effects) {
      if (e.is(setPending)) out = [...out.filter(p => p.talk !== e.value.talk), e.value];
      else if (e.is(dropPending)) out = out.filter(p => p.talk !== e.value);
    }
    return out;
  },
});

let host: PendingHost | null = null;

class PendingWidget extends WidgetType {
  constructor(readonly p: Pending, readonly text: string) { super(); }
  eq(o: PendingWidget) { return o.text === this.text && o.p.passive === this.p.passive && o.p.talk === this.p.talk; }
  toDOM(view: EditorView) {
    const box = createDiv({ cls: "tl-pending" + (this.p.passive ? " is-passive" : "") });
    const items = pickItems(this.p.answer), words = keptWords(items, pickingOf(this.p.talk, this.p.answer).picked);
    const head = box.createDiv({ cls: "tl-pending-head" });
    const b = (text: string, run: () => void, cls = "") => {
      const el = head.createSpan({ cls: "tl-pending-b " + cls, text, attr: { role: "button" } });
      el.addEventListener("mousedown", e => { e.preventDefault(); e.stopPropagation(); run(); });
    };
    if (this.p.passive) {
      head.createSpan({ cls: "tl-pending-t", text: T(`🏮 上次摘选了 ${pickingOf(this.p.talk, this.p.answer).picked.size} 段内容`, `🏮 You picked ${pickingOf(this.p.talk, this.p.answer).picked.size} parts last time`) });
      b(T("查看预览", "Preview"), () => { view.dispatch({ effects: setPending.of({ ...this.p, passive: false }) }); });
      b(T("放弃", "Drop"), () => clearPending(view, this.p));
      return box;
    }
    head.createSpan({ cls: "tl-pending-t", text: T(`待插入 · ${words}`, `To put in · ${words}`) });
    const k = (key: string) => (platform.touch ? "" : " " + key);
    b(T("写入", "Put in") + k("Tab"), () => putPending(view, this.p), "is-put");
    b(T("回到摘选", "Back to picking"), () => host?.open(view, this.p.talk));
    b(T("清空", "Clear") + k("Esc"), () => clearPending(view, this.p));
    void drawItem(box.createDiv({ cls: "tl-pending-md" }), this.text, true);
    return box;
  }
  ignoreEvent() { return true; }
}

function decos(state: EditorState): DecorationSet {
  const list = state.field(pendingField, false) ?? [], out = [];
  for (const p of list) {
    const text = pendingText(p);
    if (!text || p.pos > state.doc.length) continue;
    out.push(Decoration.widget({ widget: new PendingWidget(p, text), block: true, side: 1 }).range(state.doc.lineAt(p.pos).to));
  }
  return Decoration.set(out, true);
}

/** Writes it where it goes (the same as 插入正文 in the discussion): one undo; what was kept is let go. When it could
 *  not be written, it stays waiting (nothing is lost). */
export function putPending(view: EditorView, p: Pending): boolean {
  const text = pendingText(p);
  const went = !!text && !!host?.put(view, p.talk, p.round, text);
  if (!went) return false;
  view.dispatch({ effects: dropPending.of(p.talk) });
  clearKept(p.talk, p.answer);
  return true;
}
/** Clears it: what was kept is let go (the answer itself stays in the discussion). */
export function clearPending(view: EditorView, p: Pending) {
  clearKept(p.talk, p.answer);
  view.dispatch({ effects: dropPending.of(p.talk) });
}

/** The one shown to work with now (not one only offered after a restart). */
const active = (view: EditorView) => (view.state.field(pendingField, false) ?? []).filter(p => !p.passive && pendingText(p));

/** Tab with the cursor on the line where one waits (editor/keys.ts asks first: an open box's Tab would put the whole answer in). */
export function pendingTab(v: EditorView): boolean {
  if (!v.state.selection.main.empty) return false;
  const line = v.state.doc.lineAt(v.state.selection.main.head).number;
  const p = active(v).find(x => v.state.doc.lineAt(Math.min(x.pos, v.state.doc.length)).number === line);
  return !!p && putPending(v, p);
}

/** 待插入 in a note: the field, how it shows, and Esc (anywhere in the note, when nothing else wants it) for one at work. */
export function pending(h: PendingHost) {
  host = h;
  return [
    pendingField,
    EditorView.decorations.compute([pendingField, "doc"], decos),
    // Esc only when nothing else in the note wants it
    Prec.low(keymap.of([{ key: "Escape", run: v => { const list = active(v); for (const p of list) clearPending(v, p); return list.length > 0; } }])),
  ];
}
