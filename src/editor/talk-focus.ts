// Finds the open box of a discussion in what is drawn, and puts the keys into it.
/** The open box of a discussion under `root` (the note, or the page where a phone draws it). */
export const openBoxOf = (root: HTMLElement, talk: number) => root.querySelector<HTMLElement>(`.tl-talk.is-open[data-talk="${talk}"]`);
/** The cursor goes into an open box: its line, or its answers (keys then choose a round there). */
export function focusIn(root: HTMLElement, talk: number, where: "ask" | "rounds") {
  const box = openBoxOf(root, talk);
  (where === "ask" ? box?.querySelector<HTMLElement>(".tl-talk-input") : box?.querySelector<HTMLElement>(".tl-talk-body"))?.focus({ preventScroll: where === "rounds" });
}
