// The selection toolbar (0.5.3, design baseline 1.0 "选区工具栏：我要对这些文字做什么"): select text with the mouse
// and, once the button is released (never while dragging), a small bar shows above it: what you can do with these
// words. The lantern key opens it for a keyboard selection, with the keys in it. The buttons keep their places; ✦ marks
// the ones that ask AI (they open the request box with the words filled in: nothing goes before Tab there).
// Hovering a button teaches the typed way. Nothing here goes into the note except what a button does (one undo).
import { type EditorState, type Extension, Prec, StateEffect, StateField } from "@codemirror/state";
import { EditorView, type Tooltip, ViewPlugin, keymap, showTooltip } from "@codemirror/view";
import { askingHere, openBoxFor, fillBox } from "./ask-box";
import { imeKey } from "./ime";
import { switched } from "./on-off";
import { T } from "../i18n";
import { platform } from "../platform";
import { type BarButton, askWords, barButtons, barChange, barKind } from "./sel-bar-acts";

export interface SelBarHost {
  /** Shown by itself after a mouse selection (TeX Lantern on, the setting on, not a phone). */
  on(): boolean;
  /** Opened when you ask for it (the lantern key, the command, a phone's toolbar): TeX Lantern on. */
  can?(): boolean;
  /** 整理格式 on [from, to): the preview (ui/tidy-modal.ts). */
  tidy?(view: EditorView, from: number, to: number): void;
}

interface Bar { from: number; to: number; keys: boolean }
const barEffect = StateEffect.define<Bar | null>();

const barField = StateField.define<Bar | null>({
  create: () => null,
  update(v, tr) {
    for (const e of tr.effects) if (e.is(barEffect)) return e.value;
    if (!v) return v;
    if (tr.docChanged || asking(tr.state) || tr.effects.some(e => e.is(switched) && !e.value)) return null;
    const m = tr.state.selection.main;
    if (m.from === v.from && m.to === v.to) return v;
    // Moved by the editor itself, not by you (Obsidian shows the hidden ** of the line and the selection's ends are put
    // round them; user 12-22: the bar flashed and went): it follows the selection. Changed by you: the bar goes.
    if (!m.empty && tr.state.selection.ranges.length === 1 && !tr.isUserEvent("select") && !tr.isUserEvent("input") && !tr.isUserEvent("delete")) return { ...v, from: m.from, to: m.to };
    return null;
  },
  provide: f => showTooltip.compute([f], st => tooltipOf(st.field(f))),
});

/** A request is being written in the box: what to do with these words is settled, the bar stays away (user 12-26). */
const asking = (state: EditorState) => askingHere(state);

/** The bar is showing (the gray selection hints wait meanwhile). */
export const barOpen = (state: EditorState) => !!state.field(barField, false);

let theHost: SelBarHost | null = null;

/** The lantern key on a selection: the bar, with the keys in it. false = not a place for it. */
export function openSelBar(view: EditorView, asked = false): boolean {
  if (!theHost || !(asked ? theHost.can?.() ?? theHost.on() : theHost.on())) return false;
  const m = view.state.selection.main;
  if (m.empty || view.state.selection.ranges.length > 1 || !barKind(view.state, m.from, m.to)) return false;
  view.dispatch({ effects: barEffect.of({ from: m.from, to: m.to, keys: true }) });
  return true;
}

function tooltipOf(bar: Bar | null): Tooltip | null {
  if (!bar) return null;
  return { pos: bar.from, above: true, arrow: false, create: view => drawBar(view, bar) };
}

function drawBar(view: EditorView, bar: Bar) {
  const dom = createDiv({ cls: "tl-selbar" });
  const kind = barKind(view.state, bar.from, bar.to);
  const btns: BarButton[] = kind ? barButtons(kind, view.state, bar.from, bar.to) : [];
  const row = dom.createDiv({ cls: "tl-selbar-row", attr: { role: "toolbar" } });
  const card = dom.createDiv({ cls: "tl-selbar-card" });
  const els: HTMLElement[] = [];
  const show = (i: number) => {
    els.forEach((e, k) => e.toggleClass("is-active", k === i));
    card.empty();
    if (i < 0) return;
    card.createSpan({ cls: "tl-selbar-tag", text: btns[i].tag });
    card.createSpan({ cls: "tl-selbar-how", text: btns[i].how });
  };
  btns.forEach((b, i) => {
    if (b.id === "ask" || (b.ai && !btns[i - 1]?.ai)) row.createSpan({ cls: "tl-selbar-sep" });
    const el = row.createEl("button", { cls: "tl-selbar-btn is-" + b.id + (b.ai ? " is-ai" : ""), attr: { tabindex: "-1", "aria-label": b.tag } });
    if (b.ai) el.createSpan({ cls: "tl-selbar-mark", text: "✦" });
    el.createSpan({ text: b.label });
    el.addEventListener("mousedown", e => e.preventDefault()); // the selection in the note stays
    el.addEventListener("click", () => act(view, bar, b));
    el.addEventListener("mouseenter", () => show(i));
    el.addEventListener("mouseleave", () => show(-1));
    els.push(el);
  });
  let cur = 0;
  // Is the bar above the selection (then ↑ goes in and ↓ comes back), or below it (no room above)?
  const above = () => { const r = dom.getBoundingClientRect(), c = view.coordsAtPos(bar.from); return !c || r.bottom <= c.top + 4; };
  const enter = () => { if (!els[0]) return; cur = 0; dom.addClass("is-in"); els[0].focus({ preventScroll: true }); show(0); hint?.remove(); };
  const leave = () => { dom.removeClass("is-in"); show(-1); view.focus(); };
  row.addEventListener("keydown", e => {
    if (imeKey(e)) return; // an input method is choosing: its keys are not ours
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") { cur = (cur + (e.key === "ArrowRight" ? 1 : els.length - 1)) % els.length; els[cur].focus(); show(cur); }
    else if (e.key === "Enter" || e.key === " " || e.key === "Tab") act(view, bar, btns[cur]);
    // back to the text, the selection kept and the bar still there (a second Esc there closes it)
    else if (e.key === "Escape" || e.key === (above() ? "ArrowDown" : "ArrowUp")) leave();
    else return;
    e.preventDefault(); e.stopPropagation();
  });
  // The first few times: a faint 「↑ 进入」 at its end says how to go in with the keys (user 12-22, like a game pad)
  const hint = !platform.touch && entered() < HINT_TIMES ? row.createSpan({ cls: "tl-selbar-hint", text: T("↑ 进入", "↑ to enter") }) : null;
  current = { view, enter, above };
  return {
    dom,
    mount() {
      // where it sits is read once the editor may be measured (never during an update)
      if (hint) view.requestMeasure({ read: () => above(), write: up => { if (!up) hint.setText(T("↓ 进入", "↓ to enter")); } });
      if (bar.keys) enter();
    },
    destroy() { if (current?.view === view) current = null; },
  };
}

/** The bar shown now, for ↑ (↓ when it is below) from the note. */
let current: { view: EditorView; enter(): void; above(): boolean } | null = null;
const HINT_TIMES = 3, ENTERED = "tex-lantern-selbar-entered";
function entered(): number { try { return Number(window.localStorage.getItem(ENTERED)) || 0; } catch { return HINT_TIMES; } }
function countEntered() { try { window.localStorage.setItem(ENTERED, String(entered() + 1)); } catch { /* not kept */ } }

/** ↑ toward the bar (↓ when it shows below): into it, its first button lit. Esc in the note closes it. */
const barKeys = Prec.high(keymap.of([
  { key: "ArrowUp", run: v => into(v, true) },
  { key: "ArrowDown", run: v => into(v, false) },
  { key: "Escape", run: v => { if (!v.state.field(barField, false)) return false; v.dispatch({ effects: barEffect.of(null) }); return true; } },
]));
function into(view: EditorView, up: boolean): boolean {
  if (!view.state.field(barField, false) || !current || current.view !== view || current.above() !== up) return false;
  current.enter(); countEntered();
  return true;
}

/**
 * The same buttons for the selected text, for Obsidian's own right-click menu (Shift+F10 / the menu key too): the
 * keyboard and the mouse reach the same actions (baseline 1.0). Empty when the toolbar would not show here.
 */
export function selActs(view: EditorView): { button: BarButton; run(): void }[] {
  const m = view.state.selection.main, kind = m.empty || view.state.selection.ranges.length > 1 ? null : barKind(view.state, m.from, m.to);
  if (!theHost?.on() || !kind) return [];
  const bar = { from: m.from, to: m.to, keys: false };
  return barButtons(kind, view.state, m.from, m.to).map(button => ({ button, run: () => act(view, bar, button) }));
}

function act(view: EditorView, bar: Bar, b: BarButton) {
  const st = view.state;
  view.dispatch({ effects: barEffect.of(null) });
  if (b.id === "tidy") { if (theHost?.tidy) theHost.tidy(view, bar.from, bar.to); else view.focus(); return; }
  const change = b.ai ? null : barChange(b.id, st, bar.from, bar.to);
  if (change) { view.dispatch({ ...change, userEvent: "input.selbar", scrollIntoView: true }); view.focus(); return; }
  if (b.id === "link") { view.focus(); return; }
  // AI (or a formula only AI can write): the request box about this text, the words filled in, sent only by Tab
  const text = st.doc.sliceString(bar.from, bar.to), lead = text.length - text.trimStart().length, tail = text.length - text.trimEnd().length;
  const from = bar.from + lead, to = bar.to - tail;
  if (openBoxFor(view, to, false, "", { from, to })) fillBox(view, askWords(b.id));
  else view.focus();
}

export function selBar(host: SelBarHost): Extension {
  theHost = host;
  // After a mouse selection: once the button is up (never while dragging)
  const watch = ViewPlugin.fromClass(class {
    private down = false;
    private up = (e: MouseEvent) => {
      if (!this.down) return;
      this.down = false;
      if (e.button !== 0) return;
      window.setTimeout(() => {
        const v = this.view, m = v.state.selection.main;
        if (!host.on() || m.empty || asking(v.state) || v.state.selection.ranges.length > 1 || !barKind(v.state, m.from, m.to)) return;
        v.dispatch({ effects: barEffect.of({ from: m.from, to: m.to, keys: false }) });
      }, 0);
    };
    private press = (e: MouseEvent) => { if (e.button === 0) this.down = true; };
    // A selection made with Shift+arrows: shown once Shift is let go, as once the mouse button is up (user 12-22)
    private shift = (e: KeyboardEvent) => {
      if (e.key !== "Shift") return;
      const v = this.view, m = v.state.selection.main;
      if (!host.on() || m.empty || asking(v.state) || v.state.selection.ranges.length > 1 || v.state.field(barField, false) || !barKind(v.state, m.from, m.to)) return;
      v.dispatch({ effects: barEffect.of({ from: m.from, to: m.to, keys: false }) });
    };
    constructor(readonly view: EditorView) {
      view.contentDOM.addEventListener("mousedown", this.press);
      view.contentDOM.addEventListener("keyup", this.shift);
      view.dom.ownerDocument.addEventListener("mouseup", this.up);
    }
    destroy() {
      this.view.contentDOM.removeEventListener("mousedown", this.press);
      this.view.contentDOM.removeEventListener("keyup", this.shift);
      this.view.dom.ownerDocument.removeEventListener("mouseup", this.up);
    }
  });
  return [barField, watch, barKeys];
}
