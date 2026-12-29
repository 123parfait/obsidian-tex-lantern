// Where kept discussions live (stage 3 S5, design baseline 1.0 "三级数据"): this device's plugin folder by default,
// or a folder in the vault you choose, so they go wherever your notes go (sync) and stay when the plugin is removed.
// They are data files (.json), never notes, and nothing of them is ever in a note. 导出讨论记录 writes a backup of
// every discussion into one file in the vault that restores them as they were (what was said, when, read or not, where
// asked); 从备份导入 reads it back and asks before anything kept would change (ui/import-modal.ts). Not the same as a
// discussion's 保存为笔记, which writes a note to read and edit (services/note-talks.ts).
import { noted } from "../platform/trouble";
import { type App, Notice } from "obsidian";
import { T } from "../i18n";
import type { CoachSettings } from "../settings/settings";
import { freePath, makeFolder, ownFolder } from "./own-folder";
import { type FileAdapter, HISTORY_DIR, type HistoryIo, fileIo, folderIo } from "./history-files";
import type { TaskHistory } from "./task-history";
import { ImportModal, importedWords } from "../ui/import-modal";

/** The vault folders looked in after the plugin was installed again (the one offered is ownFolder(app, "records"); the first one is from before 0.5.5). */
export const VAULT_FOLDER = "TeX Lantern/discussions";
const KEPT_IN = [VAULT_FOLDER, "TeX Lantern/讨论记录"];

/**
 * The files of the kept discussions, wherever the setting says now. Reading them the first time: when the plugin's
 * folder has none (installed again) but the vault folder has some, they are kept there from now on.
 */
export class TalkStore implements HistoryIo {
  constructor(private a: FileAdapter, private own: string, private s: () => CoachSettings, private saved: () => Promise<void>) {}
  /** Where they are now. */
  io(folder = this.s().talkFolder): HistoryIo { return folder ? folderIo(this.a, folder) : fileIo(this.a, this.own); }
  get legacy() { return fileIo(this.a, this.own).legacy; }
  async readAll() {
    const s = this.s();
    if (!s.talkFolder) {
      const own = await fileIo(this.a, this.own).readAll().catch(noted("history-own", null));
      if (own && !own.size) for (const f of KEPT_IN) if ((await folderIo(this.a, f).readAll().catch(() => new Map())).size) { s.talkFolder = f; await this.saved(); break; }
    }
    return this.io().readAll();
  }
  write(name: string, text: string) { return this.io().write(name, text); }
  read(name: string) { return this.io().read?.(name) ?? Promise.resolve(null); }
  asides() { return this.io().asides?.() ?? Promise.resolve([]); }
  /** Files left as they are: said once a session for each kind. */
  private told = new Set<string>();
  trouble(kind: "broken" | "newer" | "unread" | "kept", names: readonly string[]) {
    if (!names.length || this.told.has(kind)) return;
    this.told.add(kind);
    const where = this.s().talkFolder || `${this.own}/${HISTORY_DIR}`;
    new Notice(kind === "broken" ? T(`有 ${names.length} 个讨论记录文件读不全（可能还没同步完）。原文件已另存为同名的 .bak，没有删除任何内容。位置：${where}`, `${names.length} discussion file(s) could not be read in full (perhaps not fully synced yet). A copy was kept next to each as .bak; nothing was deleted. Folder: ${where}`)
      : kind === "newer" ? T(`有 ${names.length} 个讨论记录文件是更新版本的 TeX Lantern 写的。这一版只读取，不会改写它们。请更新插件。`, `${names.length} discussion file(s) were written by a newer TeX Lantern. This version only reads them and never writes over them. Please update the plugin.`)
      : kind === "kept" ? T(`已清空。另有 ${names.length} 个讨论记录文件没有删除：它们是更新版本的插件写的，或者现在打不开。位置：${where}`, `Cleared. ${names.length} discussion file(s) were not deleted: written by a newer version of the plugin, or not readable right now. Folder: ${where}`)
      : T(`有 ${names.length} 个讨论记录文件暂时打不开（可能正在同步），稍后会再读；在那之前不会改写它们。`, `${names.length} discussion file(s) could not be opened right now (perhaps being synced); they will be read again shortly and are not written over until then.`), 12000);
  }
  /** Many kept: said once a session, with what to do (nothing goes by itself), until you say 以后不再提醒. */
  private gitLooked = false;
  opened() { void this.gitOnce(); }
  async gitOnce() {
    const s = this.s();
    if (this.gitLooked || s.talkGitTold) return;
    this.gitLooked = true;
    const where = s.talkFolder || `${this.own}/${HISTORY_DIR}`;
    try {
      if (!(await this.a.exists(".git"))) return;
      if ((await this.a.exists(".gitignore")) && gitIgnores(await this.a.read(".gitignore"), where)) return;
    } catch { return; }
    s.talkGitTold = true;
    await this.saved();
    new Notice(T(`这个笔记库用 Git 管理：讨论记录在「${where}」。如果仓库是公开的，讨论会跟着提交上去；不想的话，把这个文件夹写进 .gitignore。`,
      `This vault is a Git repository: discussions are kept in “${where}”. If the repository is public they would be pushed with it; to leave them out, add that folder to .gitignore.`), 20000);
  }

  many(n: { talks: number; chars: number }) {
    if (this.s().talkManyQuiet) return;
    const say = createFragment(f => {
      f.createDiv({ text: T(`讨论记录已经有 ${n.talks} 段了，都还在。建议在设置 → 高级 →「备份讨论记录」导出一份备份；不需要的可以在面板「以前的」里删掉。`,
        `You have ${n.talks} kept discussions now, all still there. A backup would be good: Settings → Advanced → “Back up discussions”. Ones you no longer need can be deleted under “Earlier” in the panel.`) });
      const quiet = f.createEl("button", { cls: "tl-notice-quiet", text: T("以后不再提醒", "Don't remind me again") });
      quiet.addEventListener("click", () => { this.s().talkManyQuiet = true; void this.saved(); notice.hide(); });
    });
    const notice = new Notice(say, 15000);
  }
}

/** The words for where they are (the panel's last line, the settings). */
/**
 * Design baseline 1.0: someone who publishes the vault with Git could push the discussions along with it. Said once,
 * the first time the history is opened, only when the vault is a Git repository whose .gitignore does not leave
 * the discussions out already.
 */
export function gitIgnores(gitignore: string, path: string): boolean {
  const parts = path.split("/");
  return gitignore.split(/\r?\n/).some(line => {
    const p = line.trim().replace(/^\/+/, "").replace(/(\/\*{1,2}|\/+)$/, "");
    if (!p || p.startsWith("#") || p.startsWith("!") || p.includes("*")) return false;
    return p.includes("/") ? path === p || path.startsWith(p + "/") : parts.includes(p);
  });
}

/** The history was opened (the list of a note's discussions, or Recent discussions): the Git word, once. */
export function historyOpened(tasks: { host: { historyIo?: unknown } }) {
  const io = tasks.host.historyIo;
  if (io instanceof TalkStore) io.opened();
}

export function storeWords(folder: string): string {
  return folder ? T(`记录保存在：笔记库里的「${folder}」（跟着笔记库同步；是数据文件，不是笔记）`, `Kept in your vault, in “${folder}” (it goes where your vault goes; data files, not notes)`)
    : T("记录保存在：这台设备 · 插件文件夹（不在笔记里；换电脑前请先导出讨论记录）", "Kept on this device, in the plugin's folder (never in your notes; export them before moving to another computer)");
}

/**
 * Move them (user 12-20: copy, check, then switch; a failure keeps the old records): everything is copied to the new
 * place, together with what is there already, and read back; only when every file there is right does the setting
 * switch, and only then do the old files that were copied go.
 */
export async function moveTalks(h: TaskHistory, store: TalkStore, s: CoachSettings, folder: string, save: () => Promise<void>): Promise<boolean> {
  folder = folder.trim().replace(/^\/+|\/+$/g, "");
  if (folder === s.talkFolder) return true;
  const old = store.io();
  const bad = await h.copyTo(store.io(folder)), ok = !bad;
  if (ok) { s.talkFolder = folder; await save(); await h.dropOld(old); }
  new Notice(ok ? T("已搬好：", "Moved. ") + storeWords(folder) : bad === "unread" ? T("没有搬：现在的位置里有讨论记录文件还没读到（可能正在同步），或者是更新版本的插件写的。记录都还在原来的地方，过一会儿再试；还是不行就先更新插件", "Not moved: a discussion file in the place they are now is not read yet (perhaps being synced), or was written by a newer version of the plugin. Every record stays where it was; try again in a while, or update the plugin first")
    : T("没搬成：新位置写不进去或读回来不对（可能正在同步），过一会儿再试。记录还在原来的地方，一条没少", "Not moved: the new place could not be written or read back right (it may be syncing). Try again in a while; every record stays where it was"));
  return ok;
}

const day = () => new Date().toISOString().slice(0, 10);
/** 导出讨论记录: a backup of every discussion in one file ("TeX Lantern/讨论备份/讨论备份 2026-12-20.json"). */
export async function exportTalks(app: App, h: TaskHistory): Promise<string | null> {
  const base = T(`讨论备份 ${day()}`, `Discussions backup ${day()}`);
  let path: string;
  try {
    const folder = ownFolder(app, "backups");
    await makeFolder(app, folder);
    path = await freePath(app, folder, base, "json");
    await app.vault.adapter.write(path, h.exportText());
  } catch { new Notice(T("导出失败：写不进笔记库", "Export failed: could not write into the vault")); return null; }
  new Notice(T(`讨论记录已备份到笔记库：${path}（换电脑或重装后，在设置里「从备份导入」）`, `Discussions backed up to your vault: ${path} (after a new computer or a reinstall: Import from a backup, in the settings)`));
  return path;
}

/**
 * 从备份导入: nothing kept changes without you choosing it. New ones come in, identical ones are skipped; when some
 * differ from the same discussion here, the choice is yours (returns "asked"). null = not a backup.
 */
export function importTalks(app: App | null, h: TaskHistory, text: string): number | "asked" | null {
  const plan = h.importPlan(text);
  if (!plan) { new Notice(T("这不是 TeX Lantern 的讨论备份文件", "This is not a TeX Lantern discussions backup")); return null; }
  if (plan.clash.length && app) { new ImportModal(app, plan, choose => h.importApply(plan, choose)).open(); return "asked"; }
  const n = h.importApply(plan, () => "mine");
  new Notice(importedWords(plan, n));
  return n;
}

/** A file picker for 从备份导入 (the vault's files, or any file of this computer). */
export function pickImport(app: App, h: TaskHistory) {
  const input = createEl("input", { attr: { type: "file", accept: ".json,application/json" } });
  input.addEventListener("change", () => { const f = input.files?.[0]; if (f) void f.text().then(t => importTalks(app, h, t)); });
  input.click();
}

/** The store of a running plugin (undefined in tests that keep discussions in memory). */
export const storeOf = (host: { historyIo?: HistoryIo }): TalkStore | undefined => (host.historyIo instanceof TalkStore ? host.historyIo : undefined);
