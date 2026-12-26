// What the rows of pictures need from Obsidian (made in index.ts).
import type { EditorState } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import type { Pic } from "./rows";

export interface RowSpot { view: EditorView; root: HTMLElement; index: number; pic: Pic; src: string | null; source: string }
export interface RowHost {
  /** Pictures can be dragged here (not on phones and tablets). */
  readonly drags: boolean;
  /** The note an editor shows ("" = none). */
  pathOf(state: EditorState): string;
  /** The address to show a picture from, or null when there is no such file. */
  address(link: string, source: string): string | null;
  /** Show one picture large. */
  enlarge(src: string): void;
  /** The right-click menu of a picture in a row. */
  menu(e: MouseEvent, spot: RowSpot): void;
}
