// The small signs on our buttons and rows: Obsidian's own line drawings, never emoji (user 12-27: they look out of
// place, and different on every system). All of one size, in the colour of the words beside them (50-discussion-list.css).
import { setIcon } from "obsidian";

/** A sign to put before or after words, or alone in a button. */
export function lineIcon(name: "paperclip" | "pin" | "file-text" | "message-circle"): HTMLElement {
  const el = createSpan({ cls: "tl-line-icon", attr: { "aria-hidden": "true" } });
  setIcon(el, name);
  return el;
}
