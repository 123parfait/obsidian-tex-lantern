// Discussions kept on this device (discuss/history.ts), so they can go on after Obsidian was closed. This file decides
// what may be kept and writes it: a discussion is kept only while every path its note ever had is known and none is
// where AI is off; the files sit in the plugin's own folder (one per note) and are never read into a prompt from here.
import { History, KeptTalk } from "../discuss/history";
import { type KeptAdopt, exportText, readExport, readExportAdopts, readFile } from "../discuss/history-format";
import { carryRounds } from "../discuss/round-merge";
import { type ClashChoice, type ImportPlan, copyKey, importPlan } from "../discuss/history-merge";
import { keptIn } from "../editor/talk-pick";
import { forgetAllReviews } from "../editor/review-keep";

import { noted } from "../platform/trouble";
import type { HistoryIo } from "./history-files"; // reading and writing the files of the kept discussions
import { type Copied, type MoveTrouble, RETRIES, RETRY_AFTER, afterTries, clearAll, copyAll, dropCopied, dropLegacy, readAgain, setAside, writeMerged } from "./history-disk";
import { type HistoryHost, mayKeep, picksOf, placeNow, placed, samePlace } from "./history-host";
export type { HistoryIo } from "./history-files";

/** Writes wait this long, so a burst of changes is one write; places that only moved wait longer. */
export const SAVE_AFTER = 2000, MOVED_AFTER = 15000;

export class TaskHistory {
  readonly store: History;
  /** Talk number (this session) → its kept name. */
  private keys = new Map<number, string>();
  /** Talks that were deep at some point (a ";;" discussion asked on with ";;;" is a deep one from then on). */
  private deep = new Set<number>();
  /** Talks of this session whose place went (kept as lost): what happens to them now does not touch the record. */
  private gone = new Set<number>();
  /** Talks with no place in an open note, gone on with in a tab (follow-ups.floats): their record keeps no place. */
  floating: (talk: number) => boolean = () => false;
  /** 临时讨论: never written; the talk is forgotten when its tab closes (unless you keep it). */
  readonly temp = new Set<number>();
  /** The old file was read and waits to be removed once its records are written in the new files. */
  private legacyLeft = false;
  /** That file as it was read. */
  private legacyText = "";
  private timer: unknown = null;
  private loaded = false;
  /** Closing (plugin off): requests stopped now are not "ended" discussions, so nothing kept changes any more. */
  private closed = false;
  private writing: Promise<void> = Promise.resolve();

  constructor(private d: HistoryHost) {
    this.store = new History({ now: () => this.now(), days: () => d.settings().talkKeepDays, mayKeep: paths => mayKeep(paths, d.settings().aiOffPaths) });
  }

  private now() { return this.d.now ? this.d.now() : Date.now(); }

  /**
   * Read the files once (at start-up). Anything no longer allowed is dropped and its file written again. A file that
   * could not be read is read again a little later (and not written over until then); when the folder itself could
   * not be read, nothing is written until it can be.
   */
  async load() {
    const io = this.d.io;
    const files = io ? await io.readAll().catch(noted("history-read", null)) : new Map<string, string | null>();
    const got = this.store.load(files ?? new Map());
    [this.blind, this.unread] = [!files, [...got.unread, ...got.broken]];
    if (io) {
      if (got.broken.length && files) await setAside(this.store, io, files, got.broken);
      io.trouble?.("newer", got.newer); io.trouble?.("unread", got.unread);
      if (this.blind || this.unread.length) this.retry(RETRIES);
    }
    const old = io?.legacy ? await io.legacy.read().catch(noted("history-legacy", null)) : null;
    // One that cannot be read in full is taken in as far as it can be, and stays
    if (old !== null) { const f = readFile(old); this.store.absorbOld(f); this.legacyLeft = !f.trouble; this.legacyText = old; }
    this.loaded = true;
    if (this.store.dirty || this.legacyLeft) this.saveSoon(true);
    this.manyNow();
  }
  /** blind = the folder could not be read at start-up (nothing is written until it can be); unread = files not read yet. */
  private blind = false; private unread: string[] = [];
  private retry(left: number) {
    const io = this.d.io;
    if (!io || left <= 0 || this.closed) return;
    const run = async () => { if (this.closed) return; ({ blind: this.blind, unread: this.unread } = await readAgain(this.store, io, this.blind, this.unread, this.now()));
      if (left <= 1) this.unread = afterTries(this.store, this.unread); // given up: broken ones copied aside may be written
      if (this.blind || this.unread.length) this.retry(left - 1); else if (this.store.dirty) this.saveSoon(true);
    };
    if (this.d.later) this.d.later(() => void run(), RETRY_AFTER); else window.setTimeout(() => void run(), RETRY_AFTER);
  }
  /** Told once a session when many are kept (nothing is ever dropped for that). */
  private toldMany = false;
  private manyNow() {
    if (this.toldMany) return;
    const m = this.store.many();
    if (m) { this.toldMany = true; this.d.io?.many?.(m); }
  }

  /** The kept name of a talk (made when it is first kept). */
  keyOf(talk: number): string | undefined { return this.keys.get(talk); }
  /** The talk a kept discussion is open as in this session (undefined = not open). */
  talkOf(key: string): number | undefined { for (const [t, k] of this.keys) if (k === key) return t; return undefined; }
  /** Kept discussions holding all these words (all of them for ""), newest first: for "Recent discussions". */
  recent(query: string) { return this.store.search(query); }
  /** A kept discussion is open in this session already (as some talk). */
  live(key: string): boolean { return this.talkOf(key) !== undefined; }
  /** A kept discussion was brought back as this talk. */
  bind(talk: number, key: string) {
    this.keys.set(talk, key);
    if (this.store.get(key)?.mode !== "quick") this.deep.add(talk);
    this.store.lost(key, false);
    this.saveSoon();
  }

  /**
   * Its place is gone (by a talk number in this session, or by a kept name): the discussion stays kept, as lost, and
   * is no longer open as that talk, so the end of its task does not take the record with it.
   */
  lose(talkOrKey: number | string, unsure = false) {
    const key = typeof talkOrKey === "number" ? this.keys.get(talkOrKey) : talkOrKey;
    if (!key) return;
    for (const [t, k] of [...this.keys]) if (k === key) { this.keys.delete(t); this.gone.add(t); }
    this.store.lost(key, true, unsure);
    this.saveSoon();
  }

  /** 取消关联: the discussion stays kept, with no place in its note (it waits in the list until you link it again). */
  unlink(talkOrKey: number | string) {
    const key = typeof talkOrKey === "number" ? this.keys.get(talkOrKey) : talkOrKey;
    if (!key) return;
    this.lose(talkOrKey);
    const rec = this.store.get(key);
    if (rec) { const next: KeptTalk = { ...rec, lost: true }; delete next.place; delete next.unsure; this.store.put(next); }
    this.saveSoon();
  }

  /**
   * A kept discussion goes on in a tab with no place in an open note (新的讨论, or one whose place is gone): open as
   * this talk, still lost (or never placed) until you link it somewhere.
   */
  float(talk: number, key: string) {
    this.keys.set(talk, key);
    if (this.store.get(key)?.mode !== "quick") this.deep.add(talk);
  }
  /** Something happened in a discussion: keep it as it is now, or let it go. */
  changed(talk: number) {
    if (this.closed || this.gone.has(talk) || this.temp.has(talk)) return;
    const tasks = this.d.board().list().filter(t => t.talk === talk);
    if (tasks.some(t => t.mode === "deep") || this.d.talks.get(talk)?.deep) this.deep.add(talk);
    const key = this.keys.get(talk);
    const t = this.d.talks.get(talk);
    if (!t) { if (key) { this.store.remove(key); this.keys.delete(talk); this.saveSoon(); } return; }
    const before = key ? this.store.get(key) : undefined;
    const opener = this.d.board().get(talk);
    const paths = [...new Set([...(before?.paths ?? []), ...tasks.flatMap(x => x.paths), t.note])];
    const rec: KeptTalk = {
      key: key ?? `${this.now().toString(36)}-${talk}-${Math.floor(Math.random() * 1e6).toString(36)}`,
      mode: this.deep.has(talk) ? "deep" : "quick",
      note: t.note, paths, source: opener?.source ?? before?.source ?? "", seen: t.seen,
      ...(opener?.boxed || before?.boxed ? { boxed: true } : {}),
      ...(this.floating(talk) ? placed(before?.place) : placed(placeNow(this.d.placeOf?.(talk)) ?? before?.place)),
      ...(this.floating(talk) && before?.lost ? { lost: true } : {}), ...(before?.title ? { title: before.title } : {}),
      rounds: carryRounds(t.rounds.map(({ task: _asked, ...r }) => r), before?.rounds ?? []), ...(before?.extra ? { extra: before.extra } : {}),
      ...(t.pick !== undefined ? { pick: t.pick } : {}),
      ...picksOf(t.rounds, keptIn(talk)),
      // Not looked at yet: an answer in its box, or the answer of its request (its 灯痕 stays "new" after a restart)
      ...(t.unread || tasks.some(x => (x.versions.length > 0 || !!x.asked) && !x.looked && !x.loose) ? { unread: true } : {}),
      // Never before the copy it goes on from, also when that came from a device whose clock is ahead
      startedAt: before?.startedAt ?? this.now(), usedAt: before && before.usedAt > this.now() ? before.usedAt + 1 : this.now(),
    };
    if (this.store.put(rec)) this.keys.set(talk, rec.key);
    else if (key) this.keys.delete(talk);
    this.saveSoon();
  }

  /**
   * Text moved around discussions in an open editor: their places are noted again, without counting as used. Written
   * a while later (never on every key), and when the plugin stops.
   */
  moved() { if (!this.closed) this.saveSoon(false, MOVED_AFTER); }

  /** The places of the discussions open now, as the editors show them (a place that did not change is left alone). */
  private notePlaces() {
    if (!this.d.placeOf) return;
    for (const [talk, key] of [...this.keys]) {
      const rec = this.store.get(key), now = this.d.placeOf(talk);
      if (!rec || !now || this.floating(talk)) continue;
      // Its note is open and nothing of it is there any more (its text was deleted): kept, as lost
      if (now === "gone") { if (this.d.talks.get(talk)?.rounds.some(r => r.taken)) this.lose(talk); continue; }
      if (!samePlace(rec.place, now)) this.store.put({ ...rec, place: now });
    }
    // Lost ones of open notes may be back (an undo, text pasted back)
    if (this.d.refind && this.store.list().some(t => t.lost)) this.d.refind();
  }

  /** A kept discussion that cannot go on any more (its request line and its answer are gone from its note). */
  forget(key: string, withTraces = false) { this.store.remove(key); this.store.talkDeleted(key, withTraces); this.saveSoon(); }
  renamed(from: string, to: string) { this.store.renamed(from, to); this.saveSoon(); }
  /** A note was deleted: its discussions stay kept, as lost (never deleted with the text). */
  deleted(note: string) { for (const t of this.store.inNote(note)) this.lose(t.key); this.store.deleted(note); this.saveSoon(); }
  /** The settings changed (places where AI is off, how long to keep): drop what may not be kept now. */
  settingsChanged() { this.store.prune(); if (this.store.dirty) this.saveSoon(); }
  /** Every kept discussion in one file that reads back as it was (导出). */
  exportText(): string { if (!this.closed) this.notePlaces(); return exportText(this.store.list(), this.now(), this.store.allAdopts()); }
  /** What AI wrote in, from the export being imported (brought in with the import, pointing at the discussions' new names). */
  private importAdopts: KeptAdopt[] = [];
  /** An export read against what is kept (导入): new, the same (skipped), or different (you choose). null = not an export. */
  importPlan(text: string): ImportPlan | null {
    const talks = readExport(text);
    this.importAdopts = talks ? readExportAdopts(text) : [];
    return talks ? importPlan(talks, k => this.store.get(k)) : null;
  }
  /**
   * What you chose for an import: the new ones come in, the same ones were skipped, each different one as you chose
   * (one open now is never replaced under you: the file's copy is kept next to it). Returns how many were written.
   */
  importApply(plan: ImportPlan, choose: (i: number) => ClashChoice): number {
    let n = 0;
    const put = (t: KeptTalk) => { if (this.store.put(t, true)) n++; }, renamed = new Map<string, string>();
    plan.fresh.forEach(put);
    plan.clash.forEach(({ theirs }, i) => {
      const c = choose(i);
      if (c === "theirs" && !this.live(theirs.key)) put(theirs);
      else if (c !== "mine") { const key = copyKey(theirs.key, k => !!this.store.get(k)); renamed.set(theirs.key, key); put({ ...theirs, key }); }
    });
    this.store.mergeAdopts(this.importAdopts, renamed, true); // 两份都留: what the copy wrote in points at the copy
    this.importAdopts = [];
    this.saveSoon(true); this.d.refind?.();
    return n;
  }
  /** What copyTo copied, for dropOld (only that goes). */
  private copied: Copied = new Map();
  /**
   * Copy everything to another place (user 12-20: copy, check, only then switch; a failure keeps what was there):
   * history-disk.ts copyAll. undefined = copied; the caller switches the setting, then calls dropOld().
   */
  async copyTo(to: HistoryIo): Promise<MoveTrouble | undefined> {
    await this.flush();
    const io = this.d.io;
    if (!io || this.blind) return "unread";
    let got: Copied | MoveTrouble = "failed";
    await (this.writing = this.writing.then(async () => { got = await copyAll(this.store, io, to); }));
    return typeof got === "string" ? got : void (this.copied = got);
  }
  /** After the switch: the new place gets the latest of everything, then the old files that were copied go. */
  async dropOld(from: HistoryIo) {
    await this.flush();
    await (this.writing = this.writing.then(() => dropCopied(this.store, from, this.copied)));
    this.copied = new Map();
    await this.flush();
  }
  /** "Clear all": every kept discussion is forgotten, the file goes at once. */
  async clear() { await this.flush(); await clearAll(this.store, this.d.io); this.keys.clear(); this.gone.clear(); forgetAllReviews(); await this.flush(); }

  /** Plugin off: write what is kept, then take no more changes. */
  close(): Promise<void> { const done = this.flush(); this.closed = true; return done; }
  saveSoon(always = false, ms = SAVE_AFTER) {
    if (!this.loaded || (!always && ms === SAVE_AFTER && !this.store.dirty) || this.timer !== null) return;
    const run = () => { this.timer = null; void this.flush(); };
    this.timer = this.d.later ? this.d.later(run, ms) : window.setTimeout(run, ms);
  }

  /** Write now (also at unload): only the files that changed. Writes happen one after the other. */
  flush(): Promise<void> {
    if (!this.loaded || !this.d.io || this.blind) return this.writing;
    if (this.timer !== null) { window.clearTimeout(this.timer as number); this.timer = null; }
    if (!this.closed) this.notePlaces();
    if (!this.store.dirty && !this.legacyLeft) return this.writing;
    const names = this.store.takeChanged(), io = this.d.io, legacy = this.legacyLeft ? io.legacy : undefined;
    this.legacyLeft = false;
    this.manyNow();
    this.writing = this.writing.then(async () => {
      const failed = await writeMerged(this.store, io, names);
      if (failed.length) { this.store.untouch(failed); if (legacy) this.legacyLeft = true; return; }
      this.store.written();
      if (this.store.dirty) this.saveSoon(true); // another device's records came in on the way
      // Everything the old file held is in the new files now: it can go
      if (legacy) await dropLegacy(this.store, legacy, this.legacyText).then(now => { if (now !== null) { this.legacyText = now; this.legacyLeft = true; this.saveSoon(true); } }, () => { this.legacyLeft = true; });
    });
    return this.writing;
  }
}

export { type FileAdapter, HISTORY_DIR, fileIo, folderIo } from "./history-files";
