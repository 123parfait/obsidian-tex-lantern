// What is said beside your sentence after 「加出处」: how far the document supports it (core/stand.ts). AI judged, these are
// only the words for it. Pure.
import { T } from "../i18n";
import type { Stand } from "../core/stand";

const short = (s: string) => { const l = Array.from(s.replace(/\s+/g, " ").trim()); return l.length > 14 ? l.slice(0, 14).join("") + "…" : l.join(""); };
/** What is said of each statement: warn = look before you take it. One that is supported needs a word only beside others. */
export function standWords(stands: readonly Stand[] | undefined): { warn: string[]; says: string[] } {
  const all = stands ?? [], several = all.length > 1, warn: string[] = [], says: string[] = [];
  for (const s of all) {
    const of = several ? T(`「${short(s.of)}」`, `“${short(s.of)}”: `) : "", why = s.why ? T(`：${s.why}`, `: ${s.why}`) : "";
    if (s.is === "supports") says.push(of + T("原文支持这句话", "The document supports this"));
    const lost = s.lost?.join(T("、", ", "));
    if (lost) { warn.push(of + T(`在有关的原文里没找到 ${lost}，没有加出处`, `${lost} is not in the sentences about this, so no source was added`) + why); continue; }
    if (s.is === "partly") warn.push(of + T("原文只支持一半", "The document supports only part of this") + why);
    if (s.is === "opposite") warn.push(of + T("原文说的相反，没有加出处", "The document says the opposite, so no source was added") + why);
    if (s.is === "none") warn.push(of + T("没找到有关的原文，没有加出处", "Nothing about this was found, so no source was added"));
  }
  return { warn, says };
}
