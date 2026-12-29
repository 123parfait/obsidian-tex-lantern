// The same listener in the main window and in every window Obsidian opens later (a note dragged out of it).
import type { Plugin } from "obsidian";

/** The element an event happened on, whichever window it belongs to (each window has its own `Element`). */
export function targetOfEvent(e: Event): Element | null {
  const at = e.target as Partial<Element> | null;
  return typeof at?.closest === "function" ? at as Element : null;
}

export function inEveryWindow<K extends keyof DocumentEventMap>(p: Plugin, type: K, run: (e: DocumentEventMap[K]) => void, capture = false) {
  const on = (doc: Document) => p.registerDomEvent(doc, type, run, capture);
  const docs = new Set([p.app.workspace.containerEl.ownerDocument]);
  p.app.workspace.iterateAllLeaves(leaf => { docs.add(leaf.view.containerEl.ownerDocument); });
  docs.forEach(on);
  p.registerEvent(p.app.workspace.on("window-open", (_, win) => on(win.document)));
}
