// Where the plugin puts the files it makes by itself (user 12-27: they lay about all over the vault): one folder, TeX
// Lantern, with one inside for each kind. Your sources have a folder of their own beside it (user 12-29): 我的资料, with
// the table, 卡片 and 原件. It is your library, not the plugin's; a library from before stays where it is. A folder is made when something first goes into it, never before. What is there
// already is never moved, and a place you chose yourself (Obsidian's attachments, a folder in the settings) comes first.
import { type App, TFile, TFolder, normalizePath, type Plugin } from "obsidian";
import { T } from "../i18n";
import type { CoachSettings } from "../settings/settings";

export const OWN = "TeX Lantern";
const LIBRARY = ["我的资料", "My sources"] as const;
/** In the library; the later names are those from before. */
const IN_LIBRARY = { sources: ["卡片", "Cards", "资料", "Sources"], files: ["原件", "Files"] } as const;
const KINDS = { drawings: ["示意图", "Drawings"], records: ["讨论记录", "discussions"], backups: ["讨论备份", "Discussion backups"] } as const;
type LibKind = keyof typeof IN_LIBRARY;
type Kind = keyof typeof KINDS | LibKind;
/** Where you moved such a folder to (kept in the settings). */
let moved: () => Record<string, string> | undefined = () => undefined;
const kept = (k: string) => { const v = moved()?.[k]; return typeof v === "string" && v ? v : ""; };
/** The one folder all of it is in, but your sources. */
export const homeFolder = () => kept("home") || OWN;
const isThere = (app: App, p: string) => app.vault.getAbstractFileByPath(p) instanceof TFolder;
/** The folder of your sources: the one you moved it to, the one there is, else a new one. */
export function libraryFolder(app: App): string {
  const home = homeFolder(), [now, other] = T("zh", "en") === "zh" ? LIBRARY : [LIBRARY[1], LIBRARY[0]];
  if (kept("library")) return kept("library");
  if (["资料", "Sources"].some(n => isThere(app, `${home}/${n}`))) return home; // (from before: the table lay in the plugin's folder)
  return !isThere(app, now) && isThere(app, other) ? other : now;
}
/** The folder for this kind of file; one you have from when you used the other language stays in use. */
export function ownFolder(app: App, kind: Kind): string {
  if (kept(kind)) return kept(kind);
  const mine = kind === "sources" || kind === "files", names: readonly string[] = mine ? IN_LIBRARY[kind] : KINDS[kind], root = mine ? libraryFolder(app) : homeFolder(), now = `${root}/${T(names[0], names[1])}`;
  return isThere(app, now) ? now : names.map(n => `${root}/${n}`).find(p => isThere(app, p)) ?? now;
}
/** You had renamed the plugin's folder and used it as your library: from now on it is that, and what the plugin makes goes into a folder of its own again. Only where new files go; nothing is moved. */
function apart(app: App, s: CoachSettings): boolean {
  const home = kept("home");
  if (!home || kept("library") || home.split("/").pop() === OWN || !["资料", "Sources"].some(n => isThere(app, `${home}/${n}`))) return false;
  const kinds = Object.fromEntries((Object.keys(KINDS) as (keyof typeof KINDS)[]).flatMap(k => { const at = kept(k) || KINDS[k].map(n => `${home}/${n}`).find(p => isThere(app, p)); return at ? [[k, at]] : []; }));
  const { home: _was, ...rest } = s.movedFolders ?? {};
  s.movedFolders = { ...rest, ...kinds, library: home };
  return true;
}
/** Made now, with the ones around it. */
export async function makeFolder(app: App, folder: string): Promise<void> {
  const path = normalizePath(folder);
  if (path !== "/" && !await app.vault.adapter.exists(path)) await app.vault.createFolder(path);
}
/** A name nothing has yet: 「保温杯剖面图.svg」, 「保温杯剖面图 2.svg」, … (asked of the disk: there "A" and "a" may be one name). version = the next version of the one called that: 「保温杯剖面图-v2.svg」. */
export async function freePath(app: App, folder: string, name: string, ext: string, version = false): Promise<string> {
  const at = folder && folder !== "/" ? folder + "/" : "";
  for (let n = version ? 2 : 1; ; n++) {
    const path = normalizePath(`${at}${name}${n > 1 ? (version ? `-v${n}` : ` ${n}`) : ""}.${ext}`);
    if (!app.vault.getAbstractFileByPath(path) && !await app.vault.adapter.exists(path)) return path;
  }
}
/** The folder for a picture of this note: yours, when you told Obsidian where attachments go; else ours. */
export async function pictureFolder(app: App, name: string, note: string): Promise<string> {
  const set = (app.vault as unknown as { getConfig?(k: string): unknown }).getConfig?.("attachmentFolderPath");
  if (typeof set !== "string" || !set.trim() || set.trim() === "/") return ownFolder(app, "drawings");
  const path = await app.fileManager.getAvailablePathForAttachment(name + ".svg", note);
  return path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
}

/** You renamed or moved a folder of ours, or one the settings name, or one around it: what is made next goes along, nothing is made anew at the old place. The list of places without AI follows as well. */
export function followFolders(p: Pick<Plugin, "app" | "registerEvent"> & { settings: CoachSettings; saveNow(): Promise<void> }) {
  moved = () => p.settings.movedFolders;
  p.app.workspace?.onLayoutReady(() => { if (apart(p.app, p.settings)) void p.saveNow(); });
  p.registerEvent(p.app.vault.on("rename", (f, old) => {
    const s = p.settings, to = (at: string) => (at === old || at.startsWith(old + "/") ? f.path + at.slice(old.length) : null);
    let any = false;
    // Where AI is off it stays off under the new name: a note, or a folder with all that is in it
    const off = s.aiOffPaths.map(r => to(r.trim().replace(/^\.?\/+|\/+$/g, "")) ?? r);
    if (off.some((r, i) => r !== s.aiOffPaths[i])) { s.aiOffPaths = off; any = true; }
    for (const k of f instanceof TFile ? [] : ["paperFolder", "talkFolder", "practiceFolder"] as const) { const now = s[k] && to(s[k]); if (now) { s[k] = now; any = true; } }
    // (they are asked for as they were before: Obsidian knows them under their new names already)
    const home = homeFolder(), into = f instanceof TFile ? null : to(home), there = (at: string) => !!p.app.vault.getAbstractFileByPath(at), libs = kept("library") ? [kept("library")] : [...LIBRARY, home];
    const inLib = Object.values(IN_LIBRARY).flat(), lib = f instanceof TFile ? undefined : libs.flatMap(l => { const now = to(l); return now && inLib.some(n => there(`${now}/${n}`)) ? [now] : []; })[0];
    for (const kind of f instanceof TFile ? [] : [...Object.keys(KINDS), ...Object.keys(IN_LIBRARY)] as Kind[]) {
      const had = s.movedFolders?.[kind], was = had ? [had] : kind === "sources" || kind === "files" ? libs.flatMap(l => IN_LIBRARY[kind].map(n => `${l}/${n}`)) : KINDS[kind].map(n => `${home}/${n}`), now = was.map(to).find(x => x && there(x));
      if (now) { s.movedFolders = { ...s.movedFolders, [kind]: now }; any = true; }
    }
    if (lib && (kept("library") || !into)) { s.movedFolders = { ...s.movedFolders, library: lib }; any = true; }
    if (into) { s.movedFolders = { ...s.movedFolders, home: into }; any = true; }
    if (into && apart(p.app, s)) any = true;
    if (any) void p.saveNow();
  }));
}
