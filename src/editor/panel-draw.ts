// What the panel of discussions shows (editor/ready-panel.ts keeps its state): the top row, the columns with their
// titles, or the list. Drawn again in place: a column that stays is never made anew, what you typed in it stays put.
import { roundCount } from "../discuss/round-count";
import { T } from "../i18n";
import { platform } from "../platform";
import { PANEL_SPLIT_KEY, clampSplit, colStatus, colsCss, drawBar, drawOneLine, drawColHead, keysLine } from "./panel-dom";
import { columns } from "./panel-state";
import { boxFor } from "./talk-block";
import { talkStatus } from "./talk-status";
import { pastHostOf } from "./past-panel";
import { panelPinned } from "./panel-pin"; import { toggleLamp } from "./lamps";
import type { PanelCtl } from "./ready-panel";

const NARROW = 660; // under this width of the editor only one column is shown

/** What a column's title says, and Stop while its follow-up is being answered. */
const doingOf = (c: PanelCtl, talk: number): { status: string; say: string; busy: boolean; running: boolean } => {
  const v = c.host.view(talk), l = v.live, busy = !!l && (l.state === "running" || l.state === "queued");
  const doing = l && l.state !== "ready" ? talkStatus(v) : v.asks || l?.asked ? T("AI 在问你", "AI asks you") : "";
  return { status: colStatus(roundCount(v.rounds), doing, busy), say: busy ? doing : "", busy, running: l?.state === "running" };
};

/** What the top row says: the tab, how many in each, pinned. */
function topRow(c: PanelCtl, cols: boolean) {
  // (each one is counted once: while the list shows, by the tab it stands in there; with the columns, what they hold is 好了)
  const l = c.list, ready = cols ? c.items.filter(i => !i.live).length : 0; l?.refresh(false);
  return { tab: cols ? "fresh" as const : c.tab, cols, pinned: panelPinned(), exp: !!c.view.state.facet(pastHostOf)?.exportAll,
    counts: { think: l?.count("think") ?? 0, fresh: Math.max(ready, l?.count("fresh") ?? 0), past: l?.count("past", cols ? new Set(c.items.filter(i => !i.live).map(i => i.talk)) : undefined) ?? 0 } };
}

/** Only the title lines again (the seconds). */
function heads(c: PanelCtl) {
  const root = c.root;
  if (!root) return;
  for (const talk of columns(c.state, c.inline)) {
    const it = c.items.find(x => x.talk === talk), head = root.querySelector<HTMLElement>(`.tl-panel-col[data-talk="${talk}"] .tl-panel-colhead`);
    if (!it || !head) continue;
    const d = doingOf(c, talk);
    drawColHead(head, c.state, it, d.status, a => c.act(a), d.busy ? () => c.host.stop(talk) : undefined, d.say);
  }
}

/** The top row while the list shows (also after a discussion went: how many there are in each tab). */
export function listBar(c: PanelCtl) {
  const bar = c.root?.querySelector<HTMLElement>(".tl-panel-bar");
  if (bar && c.inList()) drawBar(bar, c.state, c.items, [], c.inline, a => c.act(a), topRow(c, false));
}

/** The whole panel again: the list, one line, or the columns. */
export function drawPanel(c: PanelCtl) {
  const root = c.root;
  if (!root) return;
  root.toggleClass("is-list", c.inList()); if (c.inList()) root.removeClass("is-oneline");
  if (c.inList()) {
    root.addClass("is-single"); root.removeClass("is-zoom"); listBar(c);
    const host = c.view.state.facet(pastHostOf); const foot = root.querySelector<HTMLElement>(".tl-past-foot"); if (foot) { foot.setText(host?.where?.() ?? ""); if (!platform.touch) foot.createSpan({ cls: "tl-past-keys", text: T("Enter 打开 · → 更多", "Enter open · → more") }); } host?.opened?.(); c.list?.draw(); c.clearBar(); return;
  }
  // Too narrow for two (a column under ~320 px): only the active one; the others stay chips, digits and chips switch
  const p = c.state, all = columns(p, c.inline), narrow = c.view.dom.clientWidth > 0 && c.view.dom.clientWidth < NARROW;
  const cols = narrow && all.length > 1 ? [p.active !== null && all.includes(p.active) ? p.active : all[0]] : all;
  if (cols.join() !== c.showing) { c.showing = cols.join(); c.height.forget(); }
  root.toggleClass("is-zoom", p.zoom !== null && cols.length === 1);
  // One discussion: as wide as the note's text; two: half as wide again, centred on it (user 12-18)
  root.toggleClass("is-single", cols.length === 1 && p.zoom === null);
  root.toggleClass("is-alone", c.items.length === 1);
  root.toggleClass("is-narrow", narrow); // the chips show their numbers only, on one line (user 12-19)
  root.toggleClass("is-help", c.help);
  const one = c.height.oneLine(); root.toggleClass("is-oneline", one); // 一行模式: dragged down to one line (spec v0.9 T6)
  if (one) { const b = root.querySelector<HTMLElement>(".tl-panel-bar"); if (b) drawOneLine(b, c.items, c.host.failed?.(c.view.state).filter(l => !c.items.some(i => i.talk === l.talk)) ?? [], l => toggleLamp(c.view, l), t => { c.height.peek = true; c.act({ do: "bring", talk: t }); if (c.state.zoom !== t) c.act({ do: "zoom", talk: t }); }, () => { c.height.expand(); c.draw(); }); c.clearBar(); return; }
  const split = clampSplit(Number(window.localStorage?.getItem(PANEL_SPLIT_KEY) ?? 0.5) || 0.5);
  if (!root.hasClass("is-splitting")) root.querySelector<HTMLElement>(".tl-panel-cols")?.setCssProps({ "--tl-split": String(split), "--tl-cols": colsCss(cols.length, split) });
  c.clearBar();
  c.height.apply(c.help);
  const bar = root.querySelector<HTMLElement>(".tl-panel-bar"), colsEl = root.querySelector<HTMLElement>(".tl-panel-cols"), keys = root.querySelector<HTMLElement>(".tl-panel-keys");
  if (!bar || !colsEl || !keys) return;
  drawBar(bar, p, c.items, cols, c.inline, a => c.act(a), topRow(c, true));
  keysLine(keys, p.zoom !== null, c.help);
  // Columns: kept when they stay (what you typed and the light in the answers stay put), made for new ones
  for (const [talk, b] of c.boxes) if (!cols.includes(talk)) { b.dom.closest(".tl-panel-col")?.remove(); c.boxes.delete(talk); }
  colsEl.toggleClass("is-two", cols.length > 1); // the line between them
  const pet = c.host.pet();
  cols.forEach((talk, i) => {
    const it = c.items.find(x => x.talk === talk);
    if (!it) return;
    let col = colsEl.querySelector<HTMLElement>(`.tl-panel-col[data-talk="${talk}"]`);
    if (!col) {
      col = createDiv({ cls: "tl-panel-col", attr: { "data-talk": String(talk) } });
      col.createDiv({ cls: "tl-panel-colhead" });
      const box = boxFor(c.view, talk, c.inserting, pet && p.active === talk);
      col.appendChild(box.dom);
      c.boxes.set(talk, box);
      // Only after the click has put the keys where it meant to (redrawing first took the line you clicked away)
      for (const on of ["focusin", "pointerdown"]) col.addEventListener(on, () => c.drawing || window.setTimeout(() => c.act({ do: "focus", talk }), 0));
    }
    // (after the line between the columns, which is always the first child)
    if (colsEl.children[i + 1] !== col) colsEl.insertBefore(col, colsEl.children[i + 1] ?? null);
    col.toggleClass("is-active", p.active === talk);
    const head = col.querySelector<HTMLElement>(".tl-panel-colhead"), d = doingOf(c, talk);
    if (head) drawColHead(head, p, it, d.status, a => c.act(a), d.busy ? () => c.host.stop(talk) : undefined, d.say);
    c.boxes.get(talk)?.update(pet && p.active === talk);
  });
  // The seconds of an answer being written go on (once a second, only while one is)
  const running = cols.some(t => doingOf(c, t).running);
  root.toggleClass("is-writing", cols.some(t => doingOf(c, t).busy));
  if (running && c.tick === null) c.tick = window.setInterval(() => heads(c), 1000);
  else if (!running && c.tick !== null) { window.clearInterval(c.tick); c.tick = null; }
}
