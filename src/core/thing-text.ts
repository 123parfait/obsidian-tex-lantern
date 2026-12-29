// A table or a drawing inside an answer (0.5.5 long discussions): is there one, and the answer without it. An earlier
// version of the thing that stands in the note does not go to AI again: only the one in the note counts. Pure.
import { findTable } from "./table";

export type ThingText = "table" | "drawing";
/** A thing in the note a discussion is about, as it stands now. */
export interface AboutThing { kind: ThingText; text: string }

const FENCE = /^[ \t]*```+[ \t]*mermaid\b[\s\S]*?(?:^[ \t]*```+[ \t]*$|$(?![\s\S]))/gm;

export const holdsThing = (text: string, kind: ThingText) => (kind === "table" ? !!findTable(text) : new RegExp(FENCE.source, "m").test(text));

/** The first thing of this kind in a text, as it is written there. */
export function thingText(text: string, kind: ThingText): string | undefined {
  if (kind === "drawing") return new RegExp(FENCE.source, "m").exec(text)?.[0].trim();
  const t = findTable(text);
  return t ? text.slice(t.from, t.to) : undefined;
}

/** The text with every thing of this kind replaced by `say`. */
export function withoutThings(text: string, kind: ThingText, say: string): string {
  if (kind === "drawing") return text.replace(FENCE, say);
  let out = "", rest = text;
  for (let t = findTable(rest); t; t = findTable(rest)) { out += rest.slice(0, t.from) + say; rest = rest.slice(t.to); }
  return out + rest;
}
