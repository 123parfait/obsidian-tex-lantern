// Where the files of kept discussions are read and written: one file per note, in the plugin's own folder or in a
// folder of the vault you chose (stage 3 S5). Only Obsidian's file adapter, no editor.
import { noted } from "../platform/trouble";

export interface HistoryIo {
  /** A list of kept discussions was opened (TalkStore: the Git word, once). */
  opened?(): void;
  /** Every file there is: name → text (null = it is there but could not be read now, e.g. held by a sync program). */
  readAll(): Promise<Map<string, string | null>>;
  /** One file as it is now (null = not there): read again just before it is written, so another device's changes stay. */
  read?(name: string): Promise<string | null>;
  /** Files that are not written over: copied aside as broken, of a newer version, or not readable now. Said once. */
  trouble?(kind: "broken" | "newer" | "unread" | "kept", names: readonly string[]): void;
  /** The copies of broken files kept aside (.bak): they go with 全部清空. */
  asides?(): Promise<string[]>;
  /** Write one file ("" = the file goes). */
  write(name: string, text: string): Promise<void>;
  /** Many discussions are kept now (more than ADVISE_TALKS): say once that a backup or some tidying would be good. */
  many?(n: { talks: number; chars: number }): void;
  /** The one file of 0.5.2 (talks.json): read once, removed once what it held is written in the new files. */
  legacy?: { read(): Promise<string | null>; remove(): Promise<void> };
}

/** The few things of Obsidian's file adapter the history files need. */
export interface FileAdapter {
  exists(p: string): Promise<boolean>; read(p: string): Promise<string>; write(p: string, text: string): Promise<void>; remove(p: string): Promise<void>;
  list(p: string): Promise<{ files: string[]; folders: string[] }>; mkdir(p: string): Promise<void>;
}
/** The folder of the kept discussions, in the plugin's own folder. */
export const HISTORY_DIR = "discussions";
/** The files in the plugin's own folder (`dir`): one per note in `discussions/`; the 0.5.2 file was `talks.json`. */
export const fileIo = (a: FileAdapter, dir: string): HistoryIo => folderIo(a, `${dir}/${HISTORY_DIR}`, `${dir}/talks.json`);
/** The files in one folder (the plugin's, or one in the vault you chose): one per note. */
export const folderIo = (a: FileAdapter, folder: string, old?: string): HistoryIo => ({
  readAll: async () => {
    const out = new Map<string, string | null>();
    if (!(await a.exists(folder))) return out;
    for (const p of (await a.list(folder)).files) {
      const name = p.slice(p.lastIndexOf("/") + 1);
      // one file that cannot be read now is only that one: the others are read, and it is never written over
      if (name.endsWith(".json")) out.set(name, await a.read(p).catch(noted("history-file", null)));
    }
    return out;
  },
  read: async name => { const p = `${folder}/${name}`; return (await a.exists(p)) ? a.read(p) : null; },
  asides: async () => ((await a.exists(folder)) ? (await a.list(folder)).files.map(p => p.slice(p.lastIndexOf("/") + 1)).filter(n => n.endsWith(".bak")) : []),
  write: async (name, text) => {
    const p = `${folder}/${name}`;
    if (text) { if (!(await a.exists(folder))) await mkdirs(a, folder); await a.write(p, text); }
    else if (await a.exists(p)) await a.remove(p);
  },
  ...(old ? { legacy: { read: async () => (await a.exists(old) ? a.read(old) : null), remove: async () => { if (await a.exists(old)) await a.remove(old); } } } : {}),
});
/** Every folder on the way (a folder in the vault may be two deep). */
async function mkdirs(a: FileAdapter, folder: string) {
  let at = "";
  for (const part of folder.split("/")) { at = at ? `${at}/${part}` : part; if (!(await a.exists(at))) await a.mkdir(at); }
}
