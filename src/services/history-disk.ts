// The files of kept discussions, read and written so nothing in them is lost (code review 12-22): a file that cannot
// be read now, is broken or was written by a newer version is never written over; a broken one is copied aside first;
// a file is read again just before it is written, so what another device wrote there in the meantime stays.
import { noteTrouble, noted } from "../platform/trouble";
import type { History } from "../discuss/history";
import { readFile } from "../discuss/history-format";
import type { HistoryIo } from "./history-files";

/** A file not read is tried again this long after, this many times. */
export const RETRY_AFTER = 10_000, RETRIES = 6;

/** Where a broken file's copy goes: next to it, not .json (so it is never read as one of them); named by its text, so the same text is copied once. */
export const asideName = (name: string, text: string) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return `${name}.broken-${h.toString(16).padStart(8, "0")}-${text.length}.bak`;
};

/**
 * Copy broken files aside (read back to be sure), once for each text. They stay locked: read again a few times (a sync
 * may still be under way), and only after that may they be written (never removed: see writeMerged).
 */
export async function setAside(store: History, io: HistoryIo, files: ReadonlyMap<string, string | null>, names: readonly string[]): Promise<void> {
  const done: string[] = [];
  for (const name of names) {
    const text = files.get(name);
    if (typeof text !== "string" || store.aside.get(name) === text) continue;
    try {
      const to = asideName(name, text);
      if (io.read && (await io.read(to)) === text) { store.aside.set(name, text); continue; } // copied before (an earlier start)
      await io.write(to, text);
      if (io.read && (await io.read(to)) !== text) continue;
      store.aside.set(name, text);
      done.push(name);
    } catch (e) { noteTrouble("history-aside", e); /* it stays as it is, not written over */ }
  }
  if (done.length) io.trouble?.("broken", done);
}
/** Given up reading them again: broken files copied aside may be written now (what is kept for their notes). */
export function afterTries(store: History, left: readonly string[]): string[] {
  for (const n of left) if (store.aside.has(n)) store.unlock(n);
  return left.filter(n => !store.aside.has(n));
}

/**
 * Files read again (after they could not be read, or the folder could not be listed): each one read now is taken in
 * and may be written again; a broken one is copied aside. The names still not read.
 */
export async function takeIn(store: History, io: HistoryIo, files: ReadonlyMap<string, string | null>, now: number): Promise<string[]> {
  const left: string[] = [], broken: string[] = [];
  for (const [name, text] of files) {
    if (text === null) { store.lock(name); left.push(name); continue; }
    if (store.absorb(name, text)) store.unlock(name);
    else { store.lock(name); broken.push(name); left.push(name); }
  }
  if (broken.length) await setAside(store, io, files, broken);
  return left;
}

/**
 * Write these files, each one merged with what is there now. A file that would go (its records are in another file, or
 * deleted) is taken in first and goes last, and only when the others were written: its records are on the disk then.
 * The names that failed (written again next time).
 */
export async function writeMerged(store: History, io: HistoryIo, names: readonly string[]): Promise<string[]> {
  const failed: string[] = [], going = names.filter(n => !store.textOf(n));
  const takeNow = async (name: string) => { try { return !io.read || store.absorb(name, await io.read(name)); } catch { return false; } };
  for (const name of going) if (!(await takeNow(name))) failed.push(name);
  const now = new Set([...names, ...store.takeChanged()].filter(n => !failed.includes(n)));
  for (const last of [false, true]) for (const name of now) {
    if (going.includes(name) !== last) continue;
    try {
      if (last && failed.length) { failed.push(name); continue; }
      if (!(await takeNow(name))) { failed.push(name); continue; }
      const text = store.textOf(name);
      if (text || !store.aside.has(name)) await io.write(name, text); // a broken file is replaced only by records, never removed
    } catch { failed.push(name); }
  }
  return failed;
}

/** What was copied to another place: the files of the old place as they were read (dropCopied). */
export type Copied = ReadonlyMap<string, string>;
/** "unread" = a file of the old place is not read yet (or of a newer version): nothing was tried. "failed" = the new place could not be read, written or read back right. */
export type MoveTrouble = "unread" | "failed";

/**
 * Everything copied to another place (S5: copy, check, only then switch). Both places are put together round by round
 * (user 12-26: whichever copy is newer, no round of either is lost; what was deleted in one stays deleted), apart from
 * what is open here: on a failure nothing here has changed. A file that cannot be read, or is not ours to replace,
 * stops it with nothing written. Each file is written only while it is as it was read, and read back; if one is not
 * right, those written are put back as they were (putBack). The files count as changed again afterwards.
 */
export async function copyAll(store: History, from: HistoryIo, to: HistoryIo): Promise<Copied | MoveTrouble> {
  const src = await from.readAll().catch(noted("history-move-from", null));
  // (a broken file copied aside long ago stays where it is)
  if (!src || store.anyLocked || [...src].some(([name, t]) => t === null || (!!readFile(t).trouble && store.aside.get(name) !== t))) return "unread";
  const there = await to.readAll().catch(noted("history-move-read", null));
  if (!there || [...there.values()].some(t => t === null || !!readFile(t).trouble)) return "failed";
  const both = store.twin(), wrote = new Map<string, string>();
  for (const [name, text] of [...src, ...there]) both.absorb(name, text);
  both.touchAll();
  const files = [...both.changes()].filter(([name, text]) => (text || there.has(name)) && text !== there.get(name));
  // What holds records first, what goes last
  files.sort((a, b) => Number(!a[1]) - Number(!b[1]));
  let ok = true;
  try {
    for (const [name, text] of files) {
      if (to.read && ((await to.read(name)) ?? "") !== (there.get(name) ?? "")) throw new Error("changed meanwhile");
      wrote.set(name, text);
      await to.write(name, text);
    }
    const back = await to.readAll();
    ok = files.every(([name, text]) => (back.get(name) ?? "") === text);
  } catch (e) { noteTrouble("history-move-write", e); ok = false; }
  if (!ok) {
    for (const [name, text] of wrote) await putBack(to, name, text, there.get(name) ?? "").catch(noted("history-move-undo", undefined));
    return "failed";
  }
  for (const [name, text] of [...src, ...there]) store.absorb(name, text);
  store.touchAll();
  return new Map([...src].filter((f): f is [string, string] => typeof f[1] === "string" && !readFile(f[1]).trouble));
}
/**
 * After a move that failed: a file of the new place as it was before, but only while it holds what was written here (all
 * of it, or its start when the write broke off). Changed by another device since: it stays, for the next try.
 */
async function putBack(io: HistoryIo, name: string, wrote: string, was: string): Promise<void> {
  if (io.read) { const now = (await io.read(name)) ?? ""; if (now === was || !wrote.startsWith(now)) return; }
  await io.write(name, was);
}
/**
 * The old place after a switch: only the files that were copied go, and only as they were copied. One that came or
 * changed since (a sync) is taken in, to be written in the new place, and stays where it is.
 */
export async function dropCopied(store: History, from: HistoryIo, copied: Copied): Promise<void> {
  for (const name of (await from.readAll().catch(noted("history-move-old", new Map<string, string | null>()))).keys()) {
    const text = await (from.read ? from.read(name) : Promise.resolve(null)).catch(noted("history-move-old", null)); // read again just before it goes
    if (text !== null && copied.get(name) === text) await from.write(name, "").catch(noted("history-move-drop", undefined));
    else if (text) store.absorb(name, text);
  }
}
/**
 * The one file of 0.5.2 goes, but only as it was read (`was`): another device still on 0.5.2 may have written it since.
 * Then that is taken in, and its text comes back: written in the new files first, tried again after. null = done with.
 */
export async function dropLegacy(store: History, file: NonNullable<HistoryIo["legacy"]>, was: string): Promise<string | null> {
  const now = await file.read();
  if (now === was) await file.remove();
  if (now === null || now === was) return null;
  const f = readFile(now);
  if (f.trouble) return null; // half synced, maybe: it stays, and is read at the next start
  store.absorbOld(f);
  return now;
}
/** Try again what could not be read: the whole folder (blind), or the files named. What is still not read. */
export async function readAgain(store: History, io: HistoryIo, blind: boolean, unread: readonly string[], now: number): Promise<{ blind: boolean; unread: string[] }> {
  let files: Map<string, string | null> | null = null;
  if (blind) files = await io.readAll().catch(noted("history-reread", null));
  // a file gone by now reads as "" (nothing to keep apart any more)
  else { files = new Map(); for (const n of unread) files.set(n, await (io.read ? io.read(n).then(t => t ?? "") : Promise.resolve(null)).catch(() => null)); }
  return files ? { blind: false, unread: await takeIn(store, io, files, now) } : { blind, unread: [...unread] };
}

/**
 * 全部清空 (code review 12-22): what another device wrote that was not read here yet is read first, so it is cleared
 * too (not brought back by the next save); copies of broken files and the broken files themselves go. A file of a newer
 * version, or one that cannot be read now, stays (said once). Then everything kept here is forgotten.
 */
export async function clearAll(store: History, io: HistoryIo | undefined): Promise<void> {
  const files = io ? await io.readAll().catch(noted("history-clear-read", null)) : null;
  const left: string[] = [], broken: string[] = [];
  if (files) {
    for (const [name, text] of files) {
      if (text === null) { left.push(name); continue; }
      const f = readFile(text);
      if (f.trouble === "newer") left.push(name);
      else if (f.trouble) broken.push(name); // it goes with the rest
      else store.absorb(name, text);
    }
  }
  store.clear();
  for (const name of broken) { await io?.write(name, "").catch(noted("history-clear", undefined)); store.aside.delete(name); store.unlock(name); }
  if (io?.asides) for (const name of await io.asides().catch(noted("history-asides", [] as string[]))) await io.write(name, "").catch(noted("history-clear", undefined));
  if (left.length) io?.trouble?.("kept", left);
}
