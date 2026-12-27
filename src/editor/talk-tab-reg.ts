// Which discussions are open in a tab of their own (stage 3 S7, ui/talk-tab.ts). One discussion shows in one place at
// a time (user 12-20): while its tab is open there is no box for it in the note and no column in the panel, only its
// 灯痕, which says so and brings the tab to the front. The tab side sets the hooks; the editor side only asks.
// Moving a discussion between its box, the panel and a tab keeps the line you were typing and where the caret was.

/** What the tab side does (set by the plugin; none in plain tests: then nothing is ever "in a tab"). */
export interface TabHooks {
  has(talk: number): boolean;
  /** Its tab comes to the front. */
  reveal(talk: number): void;
  /** It opens in a tab (or its tab comes to the front). */
  open(talk: number): void;
  /** Its tab closes (the discussion was deleted). */
  close(talk: number): void;
}

let hooks: TabHooks | null = null;
export function setTabHooks(h: TabHooks | null) { hooks = h; }
export const tabsOn = () => !!hooks;
export const inTab = (talk: number) => !!hooks?.has(talk);
export const revealTab = (talk: number) => hooks?.reveal(talk);
export const openInTab = (talk: number) => hooks?.open(talk);
export const closeTab = (talk: number) => hooks?.close(talk);

/** Where the caret stood in a discussion's line (start, end) when it moved to another place. */
export const carets = new Map<number, [number, number]>();

/** Note where the caret is in the line of `root` (if the line is there), before the discussion moves away. */
export function keepCaret(root: ParentNode, talk: number) {
  const input = root.querySelector<HTMLTextAreaElement>(".tl-talk-input");
  if (input) carets.set(talk, [input.selectionStart ?? input.value.length, input.selectionEnd ?? input.value.length]);
}

/** The caret goes back into the line of `root` where it was (once); false = none was kept. */
export function caretBack(root: ParentNode, talk: number): boolean {
  const at = carets.get(talk), input = root.querySelector<HTMLTextAreaElement>(".tl-talk-input");
  if (!at || !input) return false;
  carets.delete(talk);
  input.focus({ preventScroll: true });
  const n = input.value.length;
  input.setSelectionRange(Math.min(at[0], n), Math.min(at[1], n));
  return true;
}
