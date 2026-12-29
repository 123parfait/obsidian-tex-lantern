// A card of 整理资料 where notes are searched and quoted (0.5.5): its properties hold what it says, so they are what is
// read of it, before its own text. Of every other note the properties are never read.
import type { App, TFile } from "obsidian";
import { bodyStart } from "../context/identity";
import { cardLink } from "../papers/card";
import { cardText } from "../papers/cite";
import { cardProps } from "../papers/names";

/** The properties of a note as a card is read: under the names of today, whatever it was made with (papers/names.ts). */
export const propsOf = (app: App, f: TFile): Record<string, unknown> | undefined => cardProps(app.metadataCache?.getFileCache?.(f)?.frontmatter);

export interface Face { text: string; /** Where the note's own text begins in `text`, and in the note. */ body: number; raw: number }
export function faceOf(app: App, f: TFile, raw: string): Face | null {
  const card = cardText(propsOf(app, f));
  if (!card) return null;
  const from = bodyStart({ length: raw.length, sliceString: (a: number, b?: number) => raw.slice(a, b) });
  return { text: `${card}\n\n${raw.slice(from)}`, body: card.length + 2, raw: from };
}

/** The card of the document this link goes to, as a link in `note` names it ("" = it has none). */
export function cardNameOf(app: App, link: string, note: string): string {
  const same = link.toLowerCase(), f = app.vault.getMarkdownFiles().find(x => cardLink(propsOf(app, x))?.link.toLowerCase() === same);
  return f ? app.metadataCache.fileToLinktext(f, note) : "";
}
