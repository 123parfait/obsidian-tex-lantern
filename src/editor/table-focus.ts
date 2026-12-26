// The keyboard and the old table in the practice note (see leaveTable). No Obsidian here (types only).
import type { WorkspaceLeaf } from "obsidian";

/**
 * A table you just wrote is edited in its own little cell editor inside the note's editor: the keyboard stays there
 * even when the note's cursor moves, and focusing the note does nothing (it counts as focused already), so the next
 * level's words went into the old table (user 12-19, twice; still seen after 0.5.2). Two parts, both judged by the
 * real keyboard focus, never by what the screen shows (design baseline 1.0):
 *   1. the keys go to the note's own text, checked again a few times over the next second (the table may take them
 *      back as it redraws);
 *   2. for a few seconds after a level change, a key typed while the focus is still in a table goes to the note at
 *      its cursor instead, and the focus with it. Nothing is lost and nothing lands in the old table.
 */
export function leaveTable(leaf: WorkspaceLeaf) {
  const view = leaf.view as unknown as { editor?: { cm?: { contentDOM: HTMLElement; focus?(): void }; replaceSelection?(t: string): void }; containerEl: HTMLElement };
  const cm = view.editor?.cm, root = view.containerEl;
  const doc = root.ownerDocument, win = doc.defaultView ?? window;
  const inTable = () => tableFocus(doc, root);
  const out = () => {
    if (!inTable()) return;
    (doc.activeElement as HTMLElement).blur();
    // the editor's own focus also puts the page's selection back on its cursor (else a key may land in the cell)
    if (cm?.focus) cm.focus(); else cm?.contentDOM.focus({ preventScroll: true });
  };
  out();
  win.requestAnimationFrame(() => win.requestAnimationFrame(out));
  for (const ms of [120, 300, 600, 1000]) win.setTimeout(out, ms);
  // 2: the keys themselves, for 4 s
  guards.get(root)?.();
  const onKey = (e: KeyboardEvent) => {
    if (e.isComposing || e.key === "Process" || e.ctrlKey || e.metaKey || e.altKey || !inTable()) return;
    if (e.key.length !== 1 && e.key !== "Enter") return;
    e.preventDefault(); e.stopPropagation();
    out();
    view.editor?.replaceSelection?.(e.key === "Enter" ? "\n" : e.key);
  };
  // the input method writes without key events we can stop: the moment it starts, the focus leaves the table
  const onCompose = () => { if (inTable()) out(); };
  root.addEventListener("keydown", onKey, true);
  root.addEventListener("compositionstart", onCompose, true);
  const stop = () => { root.removeEventListener("keydown", onKey, true); root.removeEventListener("compositionstart", onCompose, true); guards.delete(root); win.clearTimeout(timer); };
  const timer = win.setTimeout(stop, 4000);
  guards.set(root, stop);
}
const guards = new WeakMap<HTMLElement, () => void>();

/** Is the keyboard in a table's cell editor inside `root` (the real focus)? */
export function tableFocus(doc: Document, root: HTMLElement): boolean {
  const el = doc.activeElement as HTMLElement | null;
  return !!el && root.contains(el) && !!el.closest(".cm-table-widget, .table-cell-wrapper, table");
}
