// Obsidian closes the black tip of a button when the mouse leaves that button. A button that goes away under the mouse
// (the request box after Enter or Esc, a row that is drawn anew) is never left, so its tip stood there for good (user
// 12-29). One rule for every tip of the plugin: the thing it belongs to is gone, so the tip goes too.
import type { Plugin } from "obsidian";
import { inEveryWindow, targetOfEvent } from "./every-window";

export function closeStaleTips(p: Plugin) {
  let over: Element | null = null;
  const look = () => { if (over && !over.isConnected) { left(over.ownerDocument); over = null; } };
  inEveryWindow(p, "pointerover", e => {
    look();
    const el = targetOfEvent(e)?.closest("[aria-label]") ?? null;
    over = el?.closest('[class*="tl-"]') ? el : null;
  }, true);
  // (the mouse may lie still: a key took the thing away)
  inEveryWindow(p, "keyup", () => { if (over) window.setTimeout(look, 50); }, true);
}

/** What Obsidian hears when the mouse leaves something with a tip: said by a stand-in, as the thing itself is gone. */
function left(doc: Document) {
  const el = doc.body.createSpan({ attr: { "aria-label": "", "aria-hidden": "true" } });
  el.dispatchEvent(new PointerEvent("pointerout", { bubbles: true, pointerType: "mouse" }));
  el.remove();
}
