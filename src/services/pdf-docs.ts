// A document of 整理资料, wherever it is (0.5.5): in your vault, or anywhere on this computer. One outside is only ever
// read, never copied into the vault, changed or moved, and only when you picked it yourself in the system's own window.
// Its card names its content and its file name; the folder it is in is kept on this device alone.
import { type App, TFile } from "obsidian";
import { isOutside, outsideLink, readOutside } from "../papers/link";
import { node } from "../platform/node";
import { loadLocal, saveLocal } from "../platform/vault-local";

export interface Doc {
  /** In the vault, or on this computer. */
  path: string; name: string; outside: boolean;
  /** The same size and time: the same content. */
  stamp: string;
  data(): Promise<ArrayBuffer>;
}
export const vaultDoc = (app: App, f: TFile): Doc => ({ path: f.path, name: f.name, outside: false, stamp: `${f.stat.size}|${f.stat.mtime}`, data: () => app.vault.readBinary(f) });
/** A PDF at this place on this computer (null = there is none). */
export async function computerDoc(path: string): Promise<Doc | null> {
  if (!/\.pdf$/i.test(path)) return null;
  try {
    const s = await node.fs().promises.stat(path);
    if (!s.isFile()) return null;
    return { path, name: node.path().basename(path), outside: true, stamp: `${s.size}|${Math.round(s.mtimeMs)}`, data: async () => { const b = await node.fs().promises.readFile(path); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); } };
  } catch { return null; }
}

const KEPT = "tex-lantern-outside";
/** Where the documents outside the vault are, on this computer: fingerprint → path. */
export const whereIs = (id: string): string | null => loadLocal<Record<string, string>>(KEPT)?.[id] ?? null;
export function keepPlace(id: string, path: string) { const all = loadLocal<Record<string, string>>(KEPT) ?? {}; if (all[id] !== path) saveLocal(KEPT, { ...all, [id]: path }); }

const SIZES = "tex-lantern-pdf-sizes";
/** How big a document is: one of another size is not it, so a renamed one is found without reading every PDF there is. */
export const sizeOf = (id: string): string | null => loadLocal<Record<string, string>>(SIZES)?.[id] ?? null;
export function keepSize(id: string, d: Pick<Doc, "stamp">) { const all = loadLocal<Record<string, string>>(SIZES) ?? {}, size = d.stamp.split("|")[0]; if (all[id] !== size) saveLocal(SIZES, { ...all, [id]: size }); }

/** What a card links this document with. `from` = the note the link stands in. */
export function linkFor(app: App, d: Pick<Doc, "path" | "name" | "outside">, id: string, from: string): string {
  if (d.outside) return outsideLink(id, d.name);
  const f = app.vault.getAbstractFileByPath(d.path);
  return f instanceof TFile ? app.metadataCache.fileToLinktext(f, from) : d.path;
}
/** The file such a link goes to, as far as it is known here (null = not known on this device). */
export const pathOf = (app: App, link: string, from: string): string | null => (isOutside(link) ? whereIs(readOutside(link)?.id ?? "") : app.metadataCache.getFirstLinkpathDest(link, from)?.path ?? null);
