// Finds the open box of a discussion in what is drawn, and puts the keys into it.
import { showWhole } from "./thing-box";

/** The open box of a discussion under `root` (the note, or the page where a phone draws it). */
export const openBoxOf = (root: HTMLElement, talk: number) => root.querySelector<HTMLElement>(`.tl-talk.is-open[data-talk="${talk}"]`);
/** The cursor goes into an open box: its line, or its answers (keys then choose a round there). A first question that
 *  failed has no line yet: into what it says (Enter tries again there). */
export function focusIn(root: HTMLElement, talk: number, where: "ask" | "rounds") {
  const box = openBoxOf(root, talk);
  if (where === "rounds" && box) showWhole(box);
  (where === "ask" && !box?.hasClass("is-first-failed") ? box?.querySelector<HTMLElement>(".tl-talk-input") : box?.querySelector<HTMLElement>(".tl-talk-body"))?.focus({ preventScroll: where === "rounds" });
}
