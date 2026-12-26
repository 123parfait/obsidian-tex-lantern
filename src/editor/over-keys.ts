// Phones and tablets: one strip of our own right above the on-screen keyboard (the bar with buttons, the request box, the
// half-screen discussion), in place of Obsidian's toolbar while it is there. It sits on the page, not in the note.
//   iPads and Android   Obsidian draws its toolbar in the page (.mobile-toolbar): styles hide it
//   iPhones             it is drawn by the app over the page, and goes away while the page holds an element marked
//                       data-covers-native-chrome (Obsidian 1.16 does the same for its own sheets). One round button of
//                       it stays as long as the keyboard is up, "close the keyboard" (✕, seen on an iPhone 12-23): 44 px,
//                       8 px from the right edge and from the keyboard. Our strips leave that corner to it (has-corner).
// The keyboard's height comes from Obsidian (--keyboard-height on the page); without a keyboard it stands at the bottom.

import { Platform } from "obsidian";

const strips = new Set<HTMLElement>();
/** The keyboard counts as the on-screen one from this height on (a real one only shows a strip). */
export const KEYS_OPEN = 100;

export function overKeys(page: Document, cls: string): { el: HTMLElement; close(): void } {
  const el = page.body.createDiv({ cls: "tl-over-keys " + cls });
  el.dataset.coversNativeChrome = "true";
  strips.add(el);
  page.body.addClass("tl-keys-own");
  const corner = () => { el.toggleClass("has-corner", Platform.isIosApp && page.body.hasClass("has-native-chrome") && keysHeight(page) > KEYS_OPEN); };
  const stop = onKeys(page.defaultView ?? window, corner);
  corner();
  return { el, close: () => {
    stop();
    el.remove();
    strips.delete(el);
    page.body.toggleClass("tl-keys-own", [...strips].some(s => s.ownerDocument === page));
  } };
}

/** How high the on-screen keyboard stands now (0 = none: a real keyboard, or nothing being typed). */
export function keysHeight(page: Document): number {
  const root = page.documentElement;
  return parseFloat(root.style?.getPropertyValue("--keyboard-height") || getComputedStyle(root).getPropertyValue("--keyboard-height")) || 0;
}

/** Where what you can see of the note ends: our own strip, else Obsidian's toolbar (null = neither is there). */
export function keysTop(page: Document): number | null {
  const tops = Array.from(page.querySelectorAll<HTMLElement>(".tl-over-keys, .mobile-toolbar")).map(e => e.getBoundingClientRect()).filter(r => r.height > 0).map(r => r.top);
  return tops.length ? Math.min(...tops) : null;
}

/** Tell when the keyboard came or went (and the screen turned). Returns how to stop. */
export function onKeys(win: Window, run: () => void): () => void {
  const names = ["keyboardWillShow", "keyboardDidShow", "keyboardWillHide", "keyboardDidHide", "resize"];
  names.forEach(n => win.addEventListener(n, run));
  return () => names.forEach(n => win.removeEventListener(n, run));
}
