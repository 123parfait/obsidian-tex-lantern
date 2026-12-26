// Looking through kept discussions, and how much they hold. No Obsidian here.
import type { KeptTalk } from "./history-format";

const sizeOf = (t: KeptTalk) => t.rounds.reduce((n, r) => n + r.request.length + r.answer.length + (r.quote?.length ?? 0), t.seen.length + t.source.length);
/** How many characters these discussions hold in all. */
export function charsOf(talks: Iterable<KeptTalk>): number { let n = 0; for (const t of talks) n += sizeOf(t); return n; }

/** The discussions whose request or answers hold all these words (case ignored), in the order given. */
export function searchKept(list: KeptTalk[], query: string): KeptTalk[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return list;
  return list.filter(t => {
    const text = [t.source, t.note, ...t.rounds.map(r => r.request + "\n" + r.answer)].join("\n").toLowerCase();
    return words.every(w => text.includes(w));
  });
}
