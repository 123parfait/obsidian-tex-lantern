// Where the plugin puts the files it makes (user 12-27): one folder, made when it is needed; your own place comes first; a
// folder you renamed is used on, also after the language was changed; no name is taken twice.
import { TFile, TFolder, type App } from "obsidian";
import { eq } from "./harness";
import { setLang } from "../src/i18n";
import { followFolders, freePath, homeFolder, libraryFolder, makeFolder, ownFolder, pictureFolder } from "../src/services/own-folder";
import type { CoachSettings } from "../src/settings/settings";

const world = (paths: string[], attach?: string, movedFolders?: Record<string, string>) => {
  const all = new Set(paths), on: ((f: unknown, old: string) => void)[] = [], node = (p: string) => Object.assign(p.includes(".") ? new TFile() : new TFolder(), { path: p }) as TFile;
  const app = { workspace: { onLayoutReady: (f: () => void) => { setTimeout(f); } }, vault: { getAbstractFileByPath: (p: string) => (all.has(p) ? node(p) : null), adapter: { exists: async (p: string) => [...all].some(x => x.toLowerCase() === p.toLowerCase()) }, createFolder: async (p: string) => { all.add(p); }, getConfig: () => attach, on: (_: string, f: (f: unknown, old: string) => void) => { on.push(f); } },
    fileManager: { getAvailablePathForAttachment: async (n: string) => `${attach}/${n}` } } as unknown as App;
  const s = { paperFolder: "", talkFolder: "", practiceFolder: "TeX Lantern", aiOffPaths: ["私人", "日记/a.md", "*.tmp"], movedFolders } as unknown as CoachSettings;
  let saved = 0;
  followFolders({ app, settings: s, saveNow: async () => { saved++; }, registerEvent: () => undefined });
  const rename = (old: string, to: string) => { for (const p of [...all]) if (p === old || p.startsWith(old + "/")) { all.delete(p); all.add(to + p.slice(old.length)); } on.forEach(f => f(node(to), old)); };
  return { app, all, s, rename, saves: () => saved };
};
setLang("zh");
await (async () => {
  const w = world([]);
  eq("one folder, a kind each; asked where, not made yet", [ownFolder(w.app, "sources"), ownFolder(w.app, "drawings"), ownFolder(w.app, "backups"), w.all.size], ["我的资料/卡片", "TeX Lantern/示意图", "TeX Lantern/讨论备份", 0]);
  await makeFolder(w.app, ownFolder(w.app, "drawings"));
  setLang("en");
  eq("another language: the folder there is stays in use, a new kind has a name of this one", [ownFolder(w.app, "drawings"), ownFolder(w.app, "sources")], ["TeX Lantern/示意图", "My sources/Cards"]);
  setLang("zh");
  w.rename("TeX Lantern/示意图", "图片");
  eq("moved by you: what comes next goes there", [ownFolder(w.app, "drawings"), ownFolder(w.app, "sources"), w.saves()], ["图片", "我的资料/卡片", 1]);
  w.rename("图片", "附件/图");
  eq("…and again", ownFolder(w.app, "drawings"), "附件/图");
})();
await (async () => {
  const w = world(["TeX Lantern", "TeX Lantern/资料"]);
  w.rename("TeX Lantern", "工具/灯笺");
  eq("a library from before lay in the plugin's folder; renamed, it is your library, and what the plugin makes gets a folder of its own", [ownFolder(w.app, "sources"), homeFolder(), ownFolder(w.app, "drawings"), w.s.practiceFolder], ["工具/灯笺/资料", "TeX Lantern", "TeX Lantern/示意图", "工具/灯笺"]);
  w.rename("私人", "个人/私人"); w.rename("日记/a.md", "日记/b.md");
  eq("where AI is off it stays off under the new name", w.s.aiOffPaths, ["个人/私人", "日记/b.md", "*.tmp"]);
  const n = w.saves(); w.rename("别的", "别的2");
  eq("another folder: nothing to do", w.saves(), n);
})();
// ---- the library (user 12-29): 我的资料 beside the plugin's own folder
await (async () => {
  const old = world(["TeX Lantern", "TeX Lantern/资料"]);
  eq("cards from before stay where they are, and the table with them", [libraryFolder(old.app), ownFolder(old.app, "sources"), ownFolder(old.app, "files")], ["TeX Lantern", "TeX Lantern/资料", "TeX Lantern/原件"]);
  const w = world(["我的资料", "我的资料/卡片", "我的资料/原件", "TeX Lantern"]);
  eq("the new ones", [libraryFolder(w.app), ownFolder(w.app, "sources"), ownFolder(w.app, "files"), homeFolder()], ["我的资料", "我的资料/卡片", "我的资料/原件", "TeX Lantern"]);
  w.rename("我的资料/原件", "我的资料/论文原件"); w.rename("我的资料", "学习/资料库");
  eq("renamed by you: all of it goes along, the plugin's folder is as it was", [libraryFolder(w.app), ownFolder(w.app, "sources"), ownFolder(w.app, "files"), homeFolder()], ["学习/资料库", "学习/资料库/卡片", "学习/资料库/论文原件", "TeX Lantern"]);
  const x = world(["我的资料", "我的资料/照片"]);
  x.rename("我的资料", "旧东西");
  eq("a folder of yours that only has that name is none of ours", libraryFolder(x.app), "我的资料");
  const u = world(["我的资料", "我的资料/资料", "我的资料/示意图"], undefined, { home: "我的资料" });
  await new Promise(r => setTimeout(r, 1));
  eq("the plugin's folder renamed to 我的资料 before 0.5.6: it is the library now; drawings go on where they are, the rest goes to TeX Lantern", [libraryFolder(u.app), ownFolder(u.app, "sources"), ownFolder(u.app, "drawings"), ownFolder(u.app, "backups"), homeFolder(), u.saves()], ["我的资料", "我的资料/资料", "我的资料/示意图", "TeX Lantern/讨论备份", "TeX Lantern", 1]);
})();
await (async () => {
  const own = world([]), set = world([], "附件");
  eq("a picture: ours only when you set no place for attachments", [await pictureFolder(own.app, "壶", "a.md"), await pictureFolder(world([], "/").app, "壶", "a.md"), await pictureFolder(set.app, "壶", "a.md")], ["TeX Lantern/示意图", "TeX Lantern/示意图", "附件"]);
  const w = world(["图/壶.svg", "图/壶 2.svg", "Cup.svg"]);
  eq("a name nothing has, also where letters do not tell names apart", [await freePath(w.app, "图", "壶", "svg"), await freePath(w.app, "", "cup", "svg"), await freePath(w.app, "/", "new", "svg"), await freePath(world(["图/壶.svg", "图/壶-v2.svg"]).app, "图", "壶", "svg", true), await freePath(w.app, "图", "壶", "svg", true)], ["图/壶 3.svg", "cup 2.svg", "new.svg", "图/壶-v3.svg", "图/壶-v2.svg"]);
})();
