// Deleting a discussion, wherever you are looking at it (user 12-26: 「怎么删掉之前讨论的灯笼」, no place showed it):
// from its lantern (right click), its box, a column of the panel, the list 以前的 and the ⋯ of its tab. All of them ask
// the same question first (ui/remove-modal.ts), set by the plugin; without it (plain tests) nothing offers to delete.
import { setIcon } from "obsidian";
import { T } from "../i18n";

/** One discussion: by its number in this session, or by its kept name when it is not in the note any more. */
export interface RemoveAsk { talk?: number; key?: string }
type Remover = (what: RemoveAsk, done: (gone: boolean) => void) => void;

let remover: Remover | null = null;
export function setRemover(r: Remover | null) { remover = r; }
export const canRemove = () => !!remover;
/** Ask, then delete it. `done` is told what came of it. */
export function askRemove(what: RemoveAsk, done: (gone: boolean) => void = () => {}) { remover?.(what, done); }

/** The Delete key in a discussion (never while you type): asked first; kept = the cursor is back where it was. */
export function removeByKey(e: KeyboardEvent, talk: number, view: { focus(): void }): boolean {
  if (!remover || e.key !== "Delete" || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return false;
  const from = e.currentTarget as HTMLElement | null;
  askRemove({ talk }, gone => window.setTimeout(() => { if (!gone) from?.focus({ preventScroll: true }); else view.focus(); }, 0));
  return true;
}

/** What the menus call it. */
export const removeWord = () => T("删除讨论…", "Delete discussion…");

/** The small bin in a title line or a row (none where nothing can be deleted). `press` = how a click is heard there. */
export function removeButton(parent: HTMLElement, press: (b: HTMLElement) => void) {
  if (!remover) return;
  const b = parent.createEl("button", { cls: "tl-talk-remove", attr: { "aria-label": T("删除这个讨论", "Delete this discussion"), tabindex: "-1" } });
  setIcon(b, "trash-2");
  press(b);
}
