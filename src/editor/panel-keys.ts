// The one panel's own keys and clicks (editor/ready-panel.ts holds the panel). Kept apart to keep that file short.
import { setPanelPinned, panelPinned } from "./panel-pin";
import type { PanelAct } from "./panel-dom";
import { PANEL_KEYS, bring, closeOne, minimize, talkOfNum, toggleZoom } from "./panel-state";
import type { PanelCtl } from "./ready-panel";
import { pastHostOf } from "./past-panel";
import { isHelp, typedKey } from "./ime";

/**
 * The panel's own keys, before the box's (digits, letters and Alt+↑↓ only while you pick in it: never while you
 * type in a line, and never while an input method is composing). Esc goes back one layer: the line you ask in →
 * the answers → the panel closes.
 */
export function panelKey(c: PanelCtl, e: KeyboardEvent) {
  if (e.isComposing || e.key === "Process" && !isHelp(typedKey(e)) || c.inList()) return; // the list has keys of its own (editor/past-panel.ts)
  const el = e.target as HTMLElement | null, typing = !!el && (el.tagName === "TEXTAREA" || el.tagName === "INPUT" || el.isContentEditable);
  const stop = () => { e.preventDefault(); e.stopPropagation(); };
  if (c.help && e.key === "Escape") { stop(); help(c, false); return; }
  if (typing) {
    if (e.key === "Escape" && el?.hasClass("tl-talk-input")) { stop(); el.closest(".tl-talk")?.querySelector<HTMLElement>(".tl-talk-body")?.focus({ preventScroll: true }); }
    return;
  }
  if (e.ctrlKey || e.metaKey || el?.closest(".tl-talk-need")) return; // what AI asks for has keys of its own (talk-need.ts)
  const p = c.state, t = p.active, inl = c.inline;
  if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) { stop(); c.height.resize(e.key === "ArrowUp" ? 1 : -1, c.help); return; }
  if (e.altKey || e.shiftKey && e.key.length > 1) return;
  if (e.key.toLowerCase() === "l") { stop(); c.showTab(c.firstTab(true)); return; }
  const n = /^[1-9]$/.test(e.key) ? Number(e.key) : /^Digit[1-9]$/.test(e.code) && !e.shiftKey ? Number(e.code.slice(5)) : 0;
  if (n && n <= PANEL_KEYS) { const talk = talkOfNum(p, n); stop(); if (talk !== undefined) { if (inl.includes(talk)) c.jump(talk); else { c.set(bring(p, talk, inl)); c.focusActive(); } } return; }
  if (isHelp(typedKey(e))) { stop(); help(c, !c.help); return; }
  if (t === null) return;
  const k = e.key.toLowerCase();
  if (k === "f") { stop(); c.set(toggleZoom(p, t)); c.focusActive(); }
  else if (k === "-" || e.code === "Minus") { stop(); c.set(minimize(p, t, inl)); c.focusActive(); }
  else if (k === "x") { stop(); c.pins.delete(t); c.closed.add(t); c.set(closeOne(p, t, inl)); if (c.state.open) c.focusActive(); else if (c.inList()) c.list?.focusSoon(); else c.view.focus(); }
  else if (e.key === "Escape") {
    // Something of the box's own is open (what is kept, all the keys): that closes first
    const col = c.root?.querySelector(`.tl-panel-col[data-talk="${t}"]`);
    if (col?.querySelector(".tl-talk-basket") || col?.querySelector<HTMLElement>(".tl-talk-roundkeys")?.dataset.all === "1") return;
    stop(); c.hide();
  }
}

/** The table of all its keys, up or away (?, also in an empty line to ask in; user 12-26: one table, as wide as the panel). */
export function help(c: PanelCtl, on: boolean) { c.help = on; c.height.forget(); c.draw(); }

/** A click in the panel. */
export function panelAct(c: PanelCtl, a: PanelAct) {
  if (a.do === "hide") return c.hide();
  if (a.do === "pin") { setPanelPinned(!panelPinned()); return c.draw(); }
  if (a.do === "tab") return c.showTab(a.tab);
  if (a.do === "export") return c.view.state.facet(pastHostOf)?.exportAll?.();
  const t = a.talk, inl = c.inline;
  // A click that changes the columns leaves the keys in the column that is active then (never lost)
  if (a.do === "bring") { c.set(bring(c.state, t, inl)); c.focusActive(); }
  else if (a.do === "min") { c.set(minimize(c.state, t, inl)); c.focusActive(); }
  else if (a.do === "close") { c.pins.delete(t); c.closed.add(t); c.set(closeOne(c.state, t, inl)); if (c.state.open) c.focusActive(); else if (c.inList()) c.list?.focusSoon(); else c.view.focus(); }
  else if (a.do === "zoom") { c.set(toggleZoom(c.state, t)); c.focusActive(); }
  else if (a.do === "focus") { if (c.state.active !== t) c.set({ ...c.state, active: t }); }
  else if (a.do === "jump") c.jump(t);
}
