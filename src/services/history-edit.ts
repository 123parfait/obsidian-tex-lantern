// Changes to one kept discussion asked for in its tab (stage 3 S7): its name, and the note it belongs to.
import type { KeptTalk } from "../discuss/history";
import { later } from "../discuss/last-wins";
import { mayKeep } from "./history-host";
import type { TaskHistory } from "./task-history";

/** The name you gave a discussion ("" = its first question again). */
export function renameKept(h: TaskHistory, key: string, title: string) {
  const rec = h.store.get(key);
  if (!rec) return;
  const next: KeptTalk = { ...rec }, t = title.trim().slice(0, 200);
  if (t) next.title = t; else delete next.title;
  next.titleAt = later(Date.now(), rec.titleAt);
  h.store.put(next);
  h.saveSoon();
}

/**
 * A discussion that is not open moves to another note, with no place there yet (关联到笔记): it is linked where you
 * are in that note right after (task-revive.ts relinkAt). Never into a note where AI is off.
 */
export function moveKept(h: TaskHistory, key: string, note: string, aiOff: readonly string[]): boolean {
  const rec = h.store.get(key);
  if (!rec || h.live(key) || !mayKeep([...rec.paths, note], aiOff)) return false;
  const next: KeptTalk = { ...rec, note, paths: [...new Set([...rec.paths, note])], lost: true };
  delete next.place;
  h.store.put(next);
  h.saveSoon();
  return true;
}
