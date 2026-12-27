// The request (0.5.3, design baseline 1.0 "正文纯净"; spec v0.9 T1): typing ";;" opens a request written right in
// the line, in the note's own font (ask-box-dom.ts). Nothing of a request ever goes into the note, its autosave or
// its undo history: not the question, not the semicolons.
//   ";"  typed            → stays in the note as usual (a plain sign)
//   ";;" typed            → the first ";" leaves the note again (not as a step of undo), the request opens: 插入内容
//   one more ";" at once  → it turns into 讨论问题 (in place, nothing written)
//   Backspace, empty      → 讨论问题 goes back to 插入内容; 插入内容 closes, and the one ";" left is in the note again
//   Esc                   → the request closes, nothing is written; words typed stay as this note's draft
//   a click elsewhere     → with words in it, it stays open there (you can write on somewhere else); empty, it closes
//   Enter                 → sent (Shift+Enter: a new line in the question); Tab → the row of words under it
// On an empty line the request takes that line; after text it sits on the next line. Full width "；；；" and any mix
// (";；") count the same. An input method that commits several signs at once is read after it committed, never while
// it composes. Pasted text never opens it, and neither do code, formulas, the properties block, addresses and paths.
// Only signs typed one right after the other count: a ";" typed long ago or pasted is never taken out of the note.
import type { AskFirst } from "../context/read-range";
import type { RefScope } from "../context/scope";
import type { ThinkPick } from "../tasks/types";
import type { FoundPart } from "../context/find-parts";
import { EditorSelection, type EditorState, type Extension, Prec, StateEffect, StateField, Transaction } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView } from "@codemirror/view";
import { platform } from "../platform";
import { strayKeys } from "./ask-stray";
import { reveal } from "./box-place";
import { tablesDrawn } from "./guard";
import { noteAround } from "./table-cell";
import { hasTable, wholeTables } from "./table-range";
import { BoxWidget, ctls, keepDraft } from "./ask-box-dom";
import { composer } from "./ask-composer";
import { onlySigns } from "./ask-drafts";
import { signJustTyped, typedTrigger } from "./ask-trigger";
import { placeAllows, signsOf, triggerAtEnd } from "./ask-sign";
export { placeAllows, signsOf, triggerAtEnd };

/** What the box needs of whoever uses it. */
export interface AskBoxHost {
  /** The trigger set by you (default ";;"). */
  trigger(): string;
  /** The request is sent from the place `pos`: true = it went (the box closes), a string = why not (the box stays). */
  send(view: EditorView, req: AskRequest): true | string;
  /** Which note the editor shows (drafts are kept per note). */
  noteOf(state: EditorState): string;
  /** May a request start here (beyond the place rules below, e.g. AI turned off)? Default yes: the box says why later. */
  allowedAt?(state: EditorState, pos: number): boolean;
  /** Opens the AI setup, while no AI is set up yet (else undefined); `back` when it closes (the request is written on). */
  setup?(): ((back: () => void) => void) | undefined;
  /** Is AI there to be asked from this note, so that a button may offer it? Default yes. */
  offersAt?(state: EditorState): boolean;
  /** "会读：这一篇 + 2 段" under the box (null = nothing to say); found = passages of other notes kept. */
  refLabel?(state: EditorState, pos: number, scope: RefScope, sel: { from: number; to: number } | undefined, found: number): string | null;
  /** The ranges to read (会读 ▾ under the box), each with a word on it; none = no choice offered. */
  scopes?(state: EditorState): { scope: RefScope; label: string; hint: string }[];
  /** Passages of other notes for this question in this range, found on this computer (none = never looked for). */
  find?(state: EditorState, text: string, scope: RefScope): Promise<FoundPart[]>;
  /** Whether 自动 asks before a note it found goes along, and changing that. */
  readAsk?: AskFirst;
  /** The question names a note of this range (known at once, nothing is read). */
  names?(state: EditorState, text: string, scope: RefScope): boolean;
  /** Where a found passage is, said next to it (「同一个文件夹」). */
  whereFound?(state: EditorState, part: FoundPart): string;
  /** 📎 on a phone or tablet: Obsidian's own list of notes; the chosen one goes along (a string = why it cannot). */
  pickNote?(state: EditorState, done: (part: FoundPart | string) => void): void;
  /** 查看发送内容: show exactly what would be sent now; `back` when it closes (the request is written on). */
  showSent?(view: EditorView, req: AskRequest, back: () => void): void;
  /** The box opened or closed (for the bunny, hints, counters). */
  changed?(view: EditorView, open: boolean): void;
}

export interface AskRequest { pos: number; deep: boolean; text: string; note: string; sel?: { from: number; to: number }; /** What part of the note goes along (chosen under the box; left out = auto). */ ref?: RefScope; /** 思考, if chosen, for ";;;" only (left out = 自动). */ think?: ThinkPick; /** Passages of other notes that go along. */ found?: FoundPart[] }

export interface Box {
  id: number;
  /** Where the answer goes (followed through your edits). */
  pos: number;
  deep: boolean;
  /** The signs you typed, exactly ("；；", ";;；"): what Esc on an empty box writes back. */
  typed: string;
  /** Opened on selected text (editor/sel-guard.ts): the request changes [from, to), the box is right after it. */
  sel?: { from: number; to: number };
  /** Opened by a button or a command, no signs typed: none are ever written back. */
  quiet?: true;
  /** The cursor or selection of the note when it opened: the same one = you did not leave the box (ask-stray.ts). */
  at?: EditorSelection;
}

const openEffect = StateEffect.define<Box>();
const closeEffect = StateEffect.define<number>();
export const modeEffect = StateEffect.define<{ id: number; deep: boolean; typed: string }>();
/** Its cursor is in the box again: where the note's cursor stands now is not "somewhere else". */
export const backEffect = StateEffect.define<number>();
let ids = 0;

/** The open box of this editor, if any (one at a time). */
export const askBoxField = StateField.define<Box | null>({
  create: () => null,
  update(box, tr) {
    for (const e of tr.effects) {
      if (e.is(openEffect)) box = e.value;
      else if (e.is(closeEffect) && box?.id === e.value) box = null;
      else if (e.is(modeEffect) && box?.id === e.value.id) box = { ...box, deep: e.value.deep, typed: e.value.typed };
    }
    if (box && tr.effects.some(e => e.is(backEffect) && e.value === box?.id)) box = { ...box, at: tr.newSelection };
    else if (box?.at && tr.docChanged) box = { ...box, at: box.at.map(tr.changes) };
    if (box && tr.docChanged) {
      const pos = tr.changes.mapPos(box.pos, 1);
      const sel = box.sel && { from: tr.changes.mapPos(box.sel.from, 1), to: tr.changes.mapPos(box.sel.to, -1) };
      box = { ...box, pos, ...(sel ? { sel: sel.to > sel.from ? sel : undefined } : {}) };
    }
    return box;
  },
});

/** You are at the open box, not writing somewhere else in the note while it waits with its words. */
export function askingHere(state: EditorState): boolean {
  const b = state.field(askBoxField, false);
  return !!b && (platform.touch || !b.at || b.at.eq(state.selection));
}

/** When a request was last sent (an Enter right after it is the same press, not a new line in the note). */
let sentAt = 0;
const SENT_GUARD_MS = 350;

/**
 * Close the open box. restore = the typed signs go into the note as typed; one = one sign does (Backspace);
 * keep = the question stays as this note's draft; leave = the same, but the cursor is already somewhere else (a
 * click on another line) and stays there; sent / drop = nothing goes into the note.
 */
export function closeBox(view: EditorView, how: "restore" | "one" | "keep" | "leave" | "sent" | "drop") {
  const b = view.state.field(askBoxField, false);
  if (!b) return;
  const c = ctls.get(view);
  if (c && c.id === b.id) {
    // only words count: an empty question (or one of signs only) never wipes a draft kept from before
    if ((how === "keep" || how === "leave") && !onlySigns(c.input.value)) keepDraft(c, b.deep);
    ctls.delete(view);
  }
  if (how === "sent") sentAt = performance.now();
  if (how === "leave") { view.dispatch({ effects: closeEffect.of(b.id) }); return; }
  // on selected text nothing is written back: the text is selected again, as if nothing had been asked
  const back = b.sel ? "" : how === "restore" ? b.typed : how === "one" && !b.quiet ? b.typed.charAt(0) : "";
  const hadFocus = !!c && activeDocument.activeElement === c.input;
  if (b.sel && how !== "sent") {
    view.dispatch({ effects: closeEffect.of(b.id), selection: { anchor: b.sel.from, head: b.sel.to } });
    view.focus();
    return;
  }
  view.dispatch({
    effects: closeEffect.of(b.id),
    // "input", not "input.type": the signs written back are plain text, a ";" typed after them is not a new trigger
    ...(back ? { changes: { from: b.pos, insert: back }, selection: { anchor: b.pos + back.length }, userEvent: "input" } : { selection: { anchor: Math.min(b.pos, view.state.doc.length) } }),
  });
  if (hadFocus || how !== "drop") view.focus();
}

/** Open a box at `pos` (also used by the lantern key and the empty-line lantern). */
export function openBox(view: EditorView, host: AskBoxHost, pos: number, deep: boolean, typed = "", extra?: { changes?: { from: number; to: number }; sel?: { from: number; to: number } }) {
  if (noteAround(view)) { // in a table cell: the signs go, the box opens below the table
    if (extra?.changes) view.dispatch({ changes: extra.changes, annotations: Transaction.addToHistory.of(false) });
    openBoxFor(view, pos, deep, typed);
    return;
  }
  const old = view.state.field(askBoxField, false);
  if (old) closeBox(view, "keep");
  const box: Box = { id: ++ids, pos, deep, typed: typed || (deep ? ";;;" : ";;"), ...(extra?.sel ? { sel: extra.sel } : {}), ...(platform.touch && !typed ? { quiet: true as const } : {}) };
  const changes = extra?.changes && view.state.changes({ ...extra.changes, insert: "" });
  // Selected text is only marked, no longer selected: letters of an input method that miss the box would replace it (user 12-27)
  const cursor = extra?.sel && !platform.touch ? EditorSelection.single(extra.sel.to) : undefined;
  box.at = cursor ?? (changes ? view.state.selection.map(changes) : view.state.selection);
  view.dispatch({
    effects: openEffect.of(box), ...(cursor ? { selection: cursor } : {}),
    ...(changes ? { changes, annotations: Transaction.addToHistory.of(false) } : {}),
  });
  focusBox(view);
  reveal(view, ctls.get(view)?.dom);
  host.changed?.(view, true);
}

/** The cursor into the open box (it stays where it was in it). */
export function focusBox(view: EditorView): boolean {
  const c = ctls.get(view);
  if (!c || !c.input.isConnected) return false;
  c.input.focus({ preventScroll: false });
  return true;
}

/** The text in the open box right now (tests, and the bunny). */
export function boxText(view: EditorView): string | null { return ctls.get(view)?.input.value ?? null; }
/** Words put into the open box (a toolbar button): shown, the cursor after them; nothing is sent before Tab. */
export function fillBox(view: EditorView, text: string) {
  const c = ctls.get(view);
  if (!c || !text) return;
  c.input.value = text;
  c.input.dispatchEvent(new Event("input"));
  c.input.setSelectionRange(text.length, text.length);
}

const selMark = Decoration.mark({ class: "tl-sel-target" });

function decorate(state: EditorState, host: AskBoxHost): DecorationSet {
  const b = state.field(askBoxField, false);
  if (!b) return Decoration.none;
  const line = state.doc.lineAt(Math.min(b.pos, state.doc.length));
  // an empty line: the request takes this very line; after text: the line under it
  const box = line.length === 0 && (!b.sel || b.sel.to === line.from)
    ? Decoration.replace({ widget: new BoxWidget(b, host), block: true }).range(line.from, line.to)
    : Decoration.widget({ widget: new BoxWidget(b, host), block: true, side: 1 }).range(line.to);
  return Decoration.set(b.sel ? [selMark.range(b.sel.from, b.sel.to), box] : [box], true);
}

/** The host of the box in this window (set when the plugin adds the box; tests of other parts have none). */
let theHost: AskBoxHost | null = null;
/**
 * Open the box from elsewhere (selected text + ";;", the lantern key): false when there is no box here. A selection
 * that ends inside a table takes the whole table: Obsidian draws it as one piece, a box in the middle of it would not
 * show, and half a table is none.
 */
export function openBoxFor(view: EditorView, pos: number, deep: boolean, typed = "", part?: { from: number; to: number }): boolean {
  if (!theHost || view.state.field(askBoxField, false) === undefined) return false;
  const around = noteAround(view); // from inside a table cell: about the whole table, below it
  if (around) return openBoxFor(around.view, around.to, deep, typed, around);
  let sel = part;
  if (part && tablesDrawn(view.state)) {
    const end = view.state.doc.length;
    sel = wholeTables(view.state.doc, part);
    // A table at the very end of the note: an empty line under it, to stand on
    if (sel.to === end && view.state.doc.lineAt(end).text.includes("|") && hasTable(view.state.sliceDoc(sel.from, end))) {
      view.dispatch({ changes: { from: end, insert: "\n" } });
      sel = wholeTables(view.state.doc, part);
    }
  }
  openBox(view, theHost, sel ? sel.to : pos, deep, typed, sel ? { sel } : undefined);
  return true;
}

/** After one ";" on a phone or tablet: opens the box in its place (null = there is no such ";" at the cursor). */
export function askAfterSign(state: EditorState): ((view: EditorView) => void) | null {
  const host = theHost, at = host ? signJustTyped(state, host) : -1;
  if (!host || at < 0) return null;
  return view => { if (signJustTyped(view.state, host) === at) openBox(view, host, at, true, "", { changes: { from: at, to: at + 1 } }); };
}

/** The request box: interception of the trigger, the box, its keys. */
export function askBox(host: AskBoxHost): Extension {
  theHost = host;
  const trigger = typedTrigger(host);
  return [
    askBoxField, trigger.ext, strayKeys(),
    platform.touch ? composer(host, selMark) : EditorView.decorations.compute([askBoxField], s => decorate(s, host)),
    // Enter pressed again right after sending (a double press, a held key) is not a new line in the note
    Prec.highest(EditorView.domEventHandlers({
      keydown: (e) => {
        if (e.key !== "Enter" || e.isComposing || performance.now() - sentAt > SENT_GUARD_MS) return false;
        e.preventDefault();
        return true;
      },
    })),
    EditorView.inputHandler.of((view, from, to, text) => {
      if (view.composing) return false;
      return trigger.take(view, from, to, text);
    }),
    EditorView.domEventHandlers({
      compositionend: (_e, view) => { trigger.soon(view); return false; },
    }),
    // another note in this editor: the box goes, its words stay as that note's draft
    EditorView.updateListener.of(u => {
      // composed text came in (on Android the input method talks to the editor without composition events in the page)
      if (u.docChanged && u.transactions.some(t => t.isUserEvent("input.type.compose"))) trigger.soon(u.view);
      const b = u.startState.field(askBoxField, false), now = u.state.field(askBoxField, false);
      if (b && !now) host.changed?.(u.view, false);
      // the editor shows another note now: the box goes, its words stay as the old note's draft
      if (now && u.docChanged && host.noteOf(u.startState) !== host.noteOf(u.state)) { window.setTimeout(() => closeBox(u.view, "keep"), 0); return; }
      if (b && now && b.id === now.id && u.docChanged) {
        // the line of the box was deleted with the box's place in it: the box goes, its words stay
        const gone = u.changes.touchesRange(Math.max(0, b.pos - 1), b.pos) && u.state.doc.length === 0;
        if (gone) window.setTimeout(() => closeBox(u.view, "keep"), 0);
      }
    }),
  ];
}

/** The note is replaced in this editor (another file): keep the box's words as the old note's draft. */
export function boxNoteSwitched(view: EditorView) {
  const c = ctls.get(view);
  if (c) { if (!onlySigns(c.input.value)) keepDraft(c, view.state.field(askBoxField, false)?.deep); ctls.delete(view); }
}
