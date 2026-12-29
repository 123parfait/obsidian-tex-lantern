// A PDF you renamed in the computer's file manager (0.5.5, user 12-28): nobody tells Obsidian or this plugin that it is
// the same one. It is found again by itself, by its content: one outside the vault among the PDFs of the folder it was
// in, one of the vault among all of the vault. Only read for this, on this computer. Your notes are changed only when
// you say so: the card then says which name it has now, and offers to put the links right.
import { type App, TFile } from "obsidian";
import { FIELDS, cardLink } from "../papers/card";
import { isOutside, outsideLink, readOutside } from "../papers/link";
import { platform } from "../platform";
import { node } from "../platform/node";
import { propsOf } from "./card-face";
import { type Doc, computerDoc, keepPlace, keepSize, sizeOf, vaultDoc, whereIs } from "./pdf-docs";
import { fingerprint } from "./pdf-file";

const nameOf = (path: string) => path.split(/[\\/]/).pop() ?? path;
/** Content of files looked at already: path and time → fingerprint. */
const seen = new Map<string, string>();
async function idOf(d: Doc): Promise<string> {
  const key = `${d.path}|${d.stamp}`, had = seen.get(key);
  if (had) return had;
  const id = await d.data().then(fingerprint).catch(() => "");
  if (seen.size > 2000) seen.clear();
  if (id) seen.set(key, id);
  return id;
}

/** So many are read where the size of the one looked for is not known (a card from before 0.5.5's second round). */
const MOST = 200;
/** Which of these has this content. */
async function among(id: string, docs: readonly Doc[]): Promise<Doc | null> {
  const size = sizeOf(id), some = size ? docs.filter(d => d.stamp.startsWith(size + "|")) : docs.slice(0, MOST);
  for (const d of some) if (await idOf(d) === id) { keepSize(id, d); return d; }
  return null;
}

/** The document with this content outside the vault: where it was, else under another name in that folder (kept from then on). */
export async function outsideDoc(id: string): Promise<Doc | null> {
  const at = platform.cli ? whereIs(id) : null, there = at ? await computerDoc(at) : null;
  if (there) keepSize(id, there);
  if (!at || there) return there;
  const path = node.path(), dir = path.dirname(at), names = await node.fs().promises.readdir(dir).catch(() => [] as string[]);
  const found = await among(id, (await Promise.all(names.map(n => computerDoc(path.join(dir, n))))).filter((d): d is Doc => !!d));
  if (found) keepPlace(id, found.path);
  return found;
}

/** PDFs of the vault under the name they had → where they are now. */
const nowAt = new Map<string, string>();
const looked = new Map<string, Promise<TFile | null>>();
/** The PDF of the vault with this content, whatever it is called now. */
function inVault(app: App, id: string, old: string): Promise<TFile | null> {
  const all = app.vault.getFiles().filter(f => f.extension.toLowerCase() === "pdf"), key = `${id}|${all.map(f => f.path + f.stat.mtime).join("|")}`;
  let was = looked.get(key);
  if (!was) {
    if (looked.size > 20) looked.clear();
    // (the newest name first: that is the one just given)
    looked.set(key, was = among(id, all.sort((a, b) => b.stat.ctime - a.stat.ctime).map(f => vaultDoc(app, f))).then(d => { if (d) nowAt.set(nameOf(old).toLowerCase(), d.path); return d && app.vault.getFileByPath(d.path); }));
  }
  return was;
}
/** The file at this place of the vault, or the one that stood there and has another name now (as far as it was looked for). */
export function vaultPdf(app: App, path: string): TFile | null {
  const to = nowAt.get(nameOf(path).toLowerCase());
  return app.vault.getFileByPath(path) ?? (to ? app.vault.getFileByPath(to) : null);
}

const idOn = (data: Record<string, unknown>) => { for (const f of Object.values(FIELDS)) if (typeof data[f.id] === "string") return data[f.id] as string; return ""; };
/** The content of the card that names this PDF of the vault ("" = none does). */
function cardId(app: App, link: string): string {
  const name = nameOf(link).toLowerCase();
  for (const f of app.vault.getMarkdownFiles()) {
    const data = propsOf(app, f), to = data && cardLink(data), id = data && idOn(data);
    if (to && id && !isOutside(to.link) && nameOf(to.link).toLowerCase() === name) return id;
  }
  return "";
}
export const isOfCard = (app: App, link: string) => !!cardId(app, link);
/** A link to a PDF of the vault that leads nowhere: its card says which content it was. */
export async function lostPdf(app: App, link: string): Promise<TFile | null> { const id = cardId(app, link); return id ? inVault(app, id, link) : null; }

/** What a card has to say of its document: it has another name now (`fix` puts the links right), or it is nowhere. */
export type Lost = { is: "renamed"; now: string; /** So many links in so many notes. */ links: number; notes: number; fix(): Promise<void> } | { is: "gone"; name: string };
export async function lostOn(app: App, card: TFile, data: Record<string, unknown>): Promise<Lost | null> {
  const to = cardLink(data), id = idOn(data);
  if (!to || !id) return null;
  if (isOutside(to.link)) {
    const said = readOutside(to.link), doc = said ? await outsideDoc(said.id) : null, l = FIELDS.zh.file in data ? "zh" as const : "en" as const;
    if (!said || !doc) return null; // (its page says so, and where to show it: ui/page-view.ts)
    if (doc.name === said.name) return null;
    return { is: "renamed", now: doc.name, links: 0, notes: 1, fix: async () => {
      await app.fileManager.processFrontMatter(card, (fm: Record<string, unknown>) => { const k = FIELDS[l].file, v = fm[k]; if (typeof v === "string" && v.startsWith(said.name)) fm[k] = doc.name + v.slice(said.name.length); });
      await app.vault.process(card, text => text.split(outsideLink(said.id, said.name)).join(outsideLink(said.id, doc.name)));
    } };
  }
  const there = app.metadataCache.getFirstLinkpathDest(to.link, card.path);
  if (there) { keepSize(id, vaultDoc(app, there)); return null; }
  const now = await inVault(app, id, to.link);
  if (!now) return { is: "gone", name: nameOf(to.link) };
  const old = nameOf(to.link).toLowerCase(), dead = Object.entries(app.metadataCache.unresolvedLinks).flatMap(([note, all]) => { const n = Object.entries(all).filter(([l]) => nameOf(l).toLowerCase() === old).reduce((s, [, k]) => s + k, 0); return n ? [{ note, n }] : []; });
  // (letters no link can hold: then only the click finds it)
  if (/["\\#^[\]|]/.test(now.name)) return null;
  return { is: "renamed", now: now.name, links: dead.reduce((s, d) => s + d.n, 0), notes: dead.length, fix: async () => {
    for (const { note } of dead) {
      const f = app.vault.getFileByPath(note);
      if (f) await app.vault.process(f, text => text.replace(/(\[\[)([^\]|#\n]+\.pdf)(?=[\]|#])/gi, (all, open: string, link: string) => (nameOf(link).toLowerCase() === old && !app.metadataCache.getFirstLinkpathDest(link, note) ? open + app.metadataCache.fileToLinktext(now, note) : all)));
    }
  } };
}
