// Where learning from your notes reads and keeps things in Obsidian: the vault's notes, and what was learned from
// them, kept next to the settings in a few small files (this device only).
import { type App, TFile } from "obsidian";
import type { IndexStore, NoteSource } from "../learning/vault-index";

/** The vault's markdown notes, read from Obsidian's cache. */
export function vaultNotes(app: App, on: () => boolean): NoteSource {
  const file = (path: string) => { const f = app.vault.getAbstractFileByPath(path); return f instanceof TFile ? f : null; };
  return {
    list: () => app.vault.getMarkdownFiles().map(f => f.path),
    read: async path => { const f = file(path); return f ? app.vault.cachedRead(f) : ""; },
    enabled: on,
    stamp: path => { const f = file(path); return f ? `${f.stat.mtime}:${f.stat.size}` : ""; },
  };
}

/** The learned files, learned/<k>.json in the plugin's folder (dir); empty text = the file is removed. */
export function learnedFiles(app: App, dir: () => string): IndexStore {
  const a = app.vault.adapter, path = (k: number) => `${dir()}/learned/${k}.json`;
  return {
    load: async k => (await a.exists(path(k)) ? a.read(path(k)) : null),
    save: async (k, text) => {
      const p = path(k), folder = p.slice(0, p.lastIndexOf("/"));
      if (!text) { if (await a.exists(p)) await a.remove(p); return; }
      if (!(await a.exists(folder))) await a.mkdir(folder);
      await a.write(p, text);
    },
  };
}
