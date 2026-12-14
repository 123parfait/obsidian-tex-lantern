// "删不掉表格？" In Live Preview a table is drawn as a box and Backspace / Delete in an empty cell does nothing.
// When such a key really did nothing in a table that is EMPTY (no cell has anything in it), offer it (twice, then
// only when the key did nothing 3 times in a row): press Tab to delete the whole table. A table with something
// written in it is never offered.
// The offer ends as soon as anything else happens: another key, a click, the cursor leaving that table.
// One change, so one Ctrl+Z brings it back. Watches keys on the page because the cells are editors of their own.
import { Notice } from "obsidian";
import { EditorView } from "@codemirror/view";
import type { SettingsCtx, ShellCtx } from "../plugin-context";
import { effectiveKeys, keyFromEvent } from "../settings/keys";
import { T, withKeys } from "../i18n";
import { setEffect, clearEffect, slotEffect, slotField } from "./state";
import { tableRange } from "./table-range";

export const TABLE_TIP_TIMES = 2;
/** After the tip was shown TABLE_TIP_TIMES times, it still comes when the key did nothing this many times in a row. */
export const TABLE_STUCK_PRESSES = 3;

export function watchTableDelete(plugin: SettingsCtx & Pick<ShellCtx, "registerDomEvent">) {
  let offerRange: { from: number; to: number } | null = null;
  let offer: { view: EditorView; doc: string; widget: Element } | null = null;
  let misses = { widget: null as Element | null, n: 0 };
  const text = () => withKeys(T("删不掉表格？按 Tab 删掉整个表格", "Can't delete the table? Press Tab to delete the whole table"));

  const drop = () => { if (offer) offer.view.dispatch({ effects: clearEffect.of(null) }); offer = null; offerRange = null; };
  // A click anywhere, or the focus moving out of that table: the offer is gone
  plugin.registerDomEvent(activeDocument, "pointerdown", () => drop(), true);
  plugin.registerDomEvent(activeDocument, "focusin", (e: FocusEvent) => { if (offer && !offer.widget.contains(e.target as Node)) drop(); }, true);

  plugin.registerDomEvent(activeDocument, "keydown", (e: KeyboardEvent) => {
    if (offer) {
      const key = keyFromEvent(e);
      if (key === null) return; // a modifier on its own
      const { view } = offer;
      const inTable = offer.widget.isConnected && offer.widget.contains(activeDocument.activeElement);
      if (key === effectiveKeys(plugin.settings.keys).accept && inTable && view.state.doc.toString() === offer.doc) {
        const r = offerRange;
        if (r) {
          e.preventDefault(); e.stopPropagation();
          view.dispatch({ changes: { from: r.from, to: r.to }, selection: { anchor: r.from }, effects: clearEffect.of(null), userEvent: "delete" });
          view.focus();
        }
        offer = null; offerRange = null;
        return;
      }
      drop();
    }
    if ((e.key !== "Backspace" && e.key !== "Delete") || !plugin.settings.enabled || !plugin.settings.showHints) return;
    const target = e.target as HTMLElement | null;
    const widget = target?.closest?.(".cm-table-widget");
    const cell = target?.closest?.("td, th");
    if (!widget || !cell || (cell.textContent ?? "").trim()) return;
    const outer = widget.parentElement?.closest(".cm-editor");
    const view = outer ? EditorView.findFromDOM(outer as HTMLElement) : null;
    if (!view) return;
    // Typing in a table cell: empty boxes from an earlier template mean nothing any more
    if (view.state.field(slotField, false)) view.dispatch({ effects: slotEffect.of(null) });
    if (misses.widget !== widget) misses = { widget, n: 0 };
    const seen = plugin.settings.learned["table-delete"] ?? 0;
    if (seen >= TABLE_TIP_TIMES && misses.n + 1 < TABLE_STUCK_PRESSES) { misses.n++; return; } // learned: only when stuck
    const before = view.state.doc.toString();
    window.setTimeout(() => {
      if (view.state.doc.toString() !== before) { misses.n = 0; return; } // the key did something: nothing to say
      let at: number;
      try { at = view.posAtDOM(widget); } catch { return; }
      const r = tableRange(before, at);
      if (!r || !r.empty) return; // something is written in it: never offer to delete it all
      if (!widget.contains(activeDocument.activeElement)) return; // already gone elsewhere
      offerRange = r;
      offer = { view, doc: before, widget };
      misses.n = 0;
      plugin.settings.learned["table-delete"] = Math.min(TABLE_TIP_TIMES, seen + 1);
      plugin.saveSoon();
      const next = r.to < before.length ? r.to : -1;
      if (next >= 0) view.dispatch({ effects: setEffect.of({ items: [{ id: "table-delete", from: next, pos: next, insert: "", replace: false, math: false, hint: text() }], index: 0 }) });
      else new Notice(text(), 5000);
    }, 30);
  }, true);
}
