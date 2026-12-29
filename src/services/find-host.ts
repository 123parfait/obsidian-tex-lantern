// 「笔记范围：…」 looking in the vault (context/find-parts.ts says what is found): which notes are read for a range, on
// this computer only. Never a note in a folder where AI is off, never the note itself. A large vault is not read
// whole: first the notes whose name, headings, tags or aliases have one of the words (Obsidian's own cache), then
// the latest changed, at most READ_MAX of them.
import { type App, TFile, getAllTags } from "obsidian";
import { type FoundPart, type IndexedSection, type ScoredSection, FOUND_MAX, cutPart, indexNote, questionTerms, missingTerms, pickParts, termsIn } from "../context/find-parts";
import { ATTACH_CHARS, attachText } from "../context/attached";
import { namedNotes } from "../context/named-notes";
import { aiOffFor } from "../context/privacy";
import { T } from "../i18n";
import { cardLink } from "../papers/card";
import { isDoc, isOutside } from "../papers/link";
import { aboutPapers, cardText, docName, nearCards, surelyNear } from "../papers/cite";
import { faceOf, propsOf } from "./card-face";
import type { PaperOf } from "./paper-search";
import type { RefScope } from "../context/scope";

/** At most this many notes are read for one question. */
export const READ_MAX = 300;
/** Work done in one go before the editor gets its turn again (the plugin's rule for background work, ARCHITECTURE.md). */
export const SLICE_MS = 4;

/**
 * Notes made ready to search, kept while they do not change (code review 12-22: every pause in typing read and split
 * up to 300 notes again, ~31 ms at once). By path, with the file's modified time and size.
 */
const ready = new Map<string, { stamp: string; secs: IndexedSection[] }>();
const READY_MAX = 600;
/** Forget the notes kept ready (tests: to time reading them the first time). */
export const forgetReady = () => ready.clear();
async function sectionsOf(app: App, f: TFile): Promise<IndexedSection[]> {
  const stamp = `${f.stat?.mtime ?? 0}:${f.stat?.size ?? 0}`, had = ready.get(f.path);
  if (had && had.stamp === stamp) return had.secs;
  const raw = await app.vault.cachedRead(f), secs = indexNote({ path: f.path, text: faceOf(app, f, raw)?.text ?? raw });
  ready.delete(f.path);
  ready.set(f.path, { stamp, secs });
  if (ready.size > READY_MAX) ready.delete(ready.keys().next().value as string);
  return secs;
}
/** Gives the editor its turn once SLICE_MS of work has been done since the last turn. */
export function slices(ms = SLICE_MS): () => Promise<void> {
  let since = performance.now();
  return async () => {
    if (performance.now() - since < ms) return;
    await new Promise(r => window.setTimeout(r, 0));
    since = performance.now();
  };
}

/** `asked`: the words of yours that may name a note (the question itself unless said). */
export type FindParts = (note: string, noteText: string, question: string, scope: RefScope, asked?: string) => Promise<FoundPart[]>;

/** The folder a note is in ("" = the top of the vault). */
export const folderOf = (path: string) => (path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "");

/** The notes a range looks in (not the note itself, not where AI is off). */
export function notesIn(app: App, note: string, scope: RefScope, aiOff: readonly string[]): TFile[] {
  if (scope === "note") return [];
  const dir = folderOf(note);
  return app.vault.getMarkdownFiles().filter(f => f.path !== note && (!aiOff.length || !aiOffFor(f.path, aiOff))
    && (scope !== "folder" || (dir ? f.path.startsWith(dir + "/") : true)));
}

const cardOf = (app: App, f: TFile) => cardText(propsOf(app, f));
function cardsFor(app: App, files: readonly TFile[], question: string): FoundPart[] {
  const cards = files.flatMap(f => { const text = cardOf(app, f); return text ? [{ f, text }] : []; });
  const fits = cards.filter(c => surelyNear(question, c.text)).length;
  return nearCards(question, cards).map(({ f, text }) => ({ key: f.path + "#", path: f.path, name: f.basename, heading: "", text, snippet: "", terms: [], fits, ...(surelyNear(question, text) ? { named: true as const } : {}) }));
}

/** The papers there are cards of in this range, by their own paths (none whose file is not there). */
export function papersIn(app: App, note: string, scope: string): PaperOf[] {
  return notesIn(app, note, scope as RefScope, []).flatMap(f => {
    const data = propsOf(app, f), to = data && cardLink(data), text = to ? cardText(data) : "", path = to && (isOutside(to.link) ? to.link : app.metadataCache.getFirstLinkpathDest(to.link, f.path)?.path);
    return data && text && path && isDoc(path) ? [{ card: f.path, path, name: docName(data), text, title: to.words }] : [];
  });
}

/** The question names a note this range looks in, or asks for documents you have cards of (nothing is read for it). */
export const namesNote = (app: App, note: string, question: string, scope: RefScope, aiOff: readonly string[]): boolean => {
  if (scope === "note" || !question.trim()) return false;
  const files = notesIn(app, note, scope, aiOff);
  return namedNotes(question, files.map(f => f.path)).paths.length > 0 || (aboutPapers(question) && files.some(f => !!cardOf(app, f)));
};

/** A note the question names, whole (a long one: the paragraphs with words of the question first). */
async function wholeNote(app: App, f: TFile, question: string): Promise<FoundPart> {
  const note = await app.vault.cachedRead(f), raw = faceOf(app, f, note)?.text ?? note, a = attachText(f.name, raw), long = a.cut ? attachText(f.name, raw, undefined, Infinity).text : a.text;
  return { key: f.path + "#", path: f.path, name: a.name, heading: "", text: cutPart(long, questionTerms(question), ATTACH_CHARS), snippet: "", terms: [], named: true };
}

export function findHost(app: App, aiOff: () => readonly string[]): FindParts {
  return async (note, noteText, question, scope, asked = question) => {
    if (scope === "note") return [];
    let files = notesIn(app, note, scope, aiOff());
    const { paths, rest } = namedNotes(asked, files.map(f => f.path)), whole: FoundPart[] = [];
    for (const p of paths.slice(0, FOUND_MAX)) { const f = files.find(x => x.path === p); if (f) whole.push(await wholeNote(app, f, asked)); }
    // A question about documents: your cards, also for words this note has itself. All of a card that goes is AI's own
    // part of it (what it says, the sentences, the links), so it goes along without asking
    if (aboutPapers(asked)) whole.push(...cardsFor(app, files.filter(f => !paths.includes(f.path)), question));
    // The others: for what the question says besides those names
    const want = missingTerms(asked === question ? rest : question, noteText);
    if (!want.length || whole.length >= FOUND_MAX) return whole;
    files = files.filter(f => !paths.includes(f.path) && !whole.some(w => w.path === f.path));
    if (files.length > READ_MAX) {
      const named = (f: TFile) => {
        const c = app.metadataCache.getFileCache(f), fm = propsOf(app, f) as { aliases?: unknown } | undefined;
        const hay = [f.path, ...(c?.headings ?? []).map(h => h.heading), ...(c ? getAllTags(c) ?? [] : []), ...(Array.isArray(fm?.aliases) ? fm.aliases.map(String) : []), cardText(fm)].join("\n").toLowerCase();
        return want.some(t => hay.includes(t));
      };
      const first = files.filter(named), rest = files.filter(f => !first.includes(f)).sort((a, b) => (b.stat?.mtime ?? 0) - (a.stat?.mtime ?? 0));
      files = [...first, ...rest].slice(0, READ_MAX);
    }
    const turn = slices(), all: ScoredSection[] = [];
    for (const f of files) {
      for (const sec of await sectionsOf(app, f)) { all.push({ s: sec, terms: termsIn(want, sec) }); await turn(); }
    }
    return [...whole, ...pickParts(all, scope === "auto")].slice(0, Math.max(FOUND_MAX, whole.length));
  };
}

/** For the menu: how many notes a range has, and the folder's name. */
export function rangeFacts(app: App, note: string, aiOff: readonly string[]): { folder: string; inFolder: number; inVault: number } {
  const dir = folderOf(note);
  return { folder: dir.replace(/^.*\//, ""), inFolder: notesIn(app, note, "folder", aiOff).length + 1, inVault: notesIn(app, note, "vault", aiOff).length + 1 };
}

/** Where a found passage is, said next to it: 「同一个文件夹」 or 「文件夹「旧笔记」」. */
export function whereFound(note: string, p: Pick<FoundPart, "path">): string {
  if (isOutside(p.path)) return T("这台电脑上的 PDF，不在笔记库里", "a PDF on this computer, not in the vault");
  const a = folderOf(note), b = folderOf(p.path);
  if (a === b) return T("同一个文件夹", "same folder");
  const name = b ? b.replace(/^.*\//, "") : "";
  return name ? T(`文件夹「${name}」`, `folder “${name}”`) : T("笔记库最外层", "top of the vault");
}
