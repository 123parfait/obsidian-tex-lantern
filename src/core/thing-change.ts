// What AI changes in a table or a drawing of the note (0.5.5 灯笺), worked out and not written yet: the gray text of that
// answer carries it (core/types.ts `thing`), and editor/change-review.ts draws it over the one in the note.

/** Whose answer it is: a request at its place in the note, or a round of a discussion that was asked in its box. */
export type ChangeOwner = number | { talk: number; round: number };

export interface ThingChange {
  /** What it takes the place of in the note (nothing: `from` = `to`), and what goes in. */
  from: number; to: number; text: string;
  /** Where AI's words stand in `text`, and what they replaced. */
  parts: [number, number][]; before: string;
  /** Draws the new one (AI's words in green, yours that go struck through). */
  draw: (el: HTMLElement) => void;
  /** What changes, in a few words (said in orange when something of yours goes: loses); what cannot be seen in it (notes). */
  title: string; /** The same for the lantern beside it, with the names of what is new. */ did?: string; loses: boolean; notes: string[];
  /** The request typed after it, taken away before writing. */
  drop?: { from: number; to: number };
  /** Something is written first (a picture file): gives the text that goes in, null = it failed and nothing goes in. */
  save?: () => Promise<string | null>;
  owner: ChangeOwner;
}

/** The same change, `by` further on in the note. */
export const changeMoved = (c: ThingChange, by: number): ThingChange => (!by ? c : { ...c, from: c.from + by, to: c.to + by, ...(c.drop ? { drop: { from: c.drop.from + by, to: c.drop.to + by } } : {}) });
