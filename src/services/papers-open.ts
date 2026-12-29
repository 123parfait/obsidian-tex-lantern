// The ways to 整理资料 (0.5.5): 「整理资料…」 in the menu of the light (any PDF of this computer), a PDF's own menu in
// Obsidian, the menu of a folder with PDFs, and a request that says so. With AI off none of them is there: someone who
// does not use AI sees nothing of this. Nothing is looked for by itself, not at the start and not in the background.
import { type Menu, Notice, Platform, type Plugin, TFile, TFolder } from "obsidian";
import { isProgram } from "../ai/which";
import { aiErrorText } from "../i18n/ai-errors";
import { T } from "../i18n";
import { targetOf } from "../papers/link";
import { loadLocal, saveLocal } from "../platform/vault-local";
import { type CoachSettings, aiMay } from "../settings/settings";
import { CollectModal } from "../ui/collect-modal";
import { quotaLine } from "../ui/quota-line";
import type { AiService } from "./ai-service";
import { registerCards } from "./card-view";
import { TROUBLE, collect, oneWaiting } from "./collect-one";
import { docAt, openSource, pickPdfs, registerOutside } from "./outside";
import { followFolders } from "./own-folder";
import { PDF, Papers } from "./papers";
import { type Batch, ManyPapers } from "./papers-many";
import { type ManyHost, ManyJob, type Tell } from "./papers-many-open";
import { type Doc, vaultDoc } from "./pdf-docs";
import type { TaskService } from "./task-service";

let fromBox: ((text: string, note: string) => true | string | null) | null = null;
/** A request that says 「整理这份资料 [[x.pdf]]」 is done here and not sent as a question: true = its window opened, a string = what is missing, null = not meant. */
export const askedToCollect = (text: string, note: string) => fromBox?.(text, note) ?? null;
const MEANT = /资料表|整理.{0,6}(?:资料|论文|文献|成.{0,2}卡片)|\bsources\b/i, ALONE = /^\s*(?:把.{0,6})?(?:收进|放进|加进|加到)资料表[。.！!]?\s*$|^\s*add (?:this |it )?to (?:my |your )?sources[.!]?\s*$/i, LINK = /!?\[\[([^\]|#]+\.pdf)(?:[#|][^\]]*)?\]\]/gi;

/** What was begun and is not done: the folder of the vault, or the files you had picked (on this device only). */
const LAST = "tex-lantern-batch";
type Last = { folder: string } | { files: string[] };
const holdsPdf = (f: TFolder): boolean => f.children.some(c => (c instanceof TFolder ? holdsPdf(c) : c instanceof TFile && PDF.test(c.name)));
const pdfsOf = (f: TFolder): TFile[] => f.children.flatMap(c => (c instanceof TFolder ? pdfsOf(c) : c instanceof TFile && PDF.test(c.name) ? [c] : [])).sort((a, b) => (a.path < b.path ? -1 : 1));

// (an interface, not `Plugin & {…}`: the community scan takes `settings` there for the one Obsidian has since 1.13, an error)
export interface PapersPlugin extends Plugin { settings: CoachSettings; aiService: AiService; tasks?: TaskService; openSources?: ((back?: () => void) => void) | null; lightUp?: (words: string, go: () => void, stay?: string, busy?: boolean) => () => void; saveNow(): Promise<void> }
/** The table by a command, and 「重新读一遍」 in the menu of a card too: a row of the table, the card in the list of files (user 12-29: it was looked for there). Gives back what adds it for a PDF that has one. */
function cardWays(p: PapersPlugin, papers: Papers, on: () => boolean, again: (card: TFile) => Promise<void>) {
  const add = (menu: Menu, f: TFile) => { if (on() && papers.cards().some(c => c.file === f)) menu.addItem(i => i.setTitle(T("重新读一遍", "Read it again")).setIcon("refresh-cw").setSection("action").onClick(() => void again(f))); };
  p.registerEvent(p.app.workspace.on("files-menu", (menu, files) => { const [f] = files; if (files.length === 1 && f instanceof TFile) add(menu, f); }));
  p.registerEvent(p.app.workspace.on("file-menu", (menu, f) => { if (f instanceof TFile) add(menu, f); }));
  p.addCommand({ id: "open-sources", name: T("打开资料表", "Open the table of your sources"), checkCallback: checking => {
    const ok = papers.cards().length > 0;
    if (ok && !checking) void papers.openTable();
    return ok;
  } });
  return add;
}
export function registerPapers(p: PapersPlugin): Papers {
  const app = p.app, papers = new Papers({ app, settings: () => p.settings, ask: (prompt, how) => p.aiService.client.ask(prompt, how), mayAsk: () => p.aiService.manualAllowed() });
  const word = () => T("整理成资料卡片", "Make a card of this source"), on = () => p.settings.enabled && aiMay(p.settings, "manual", 0);
  const today = () => { const u = p.aiService.client.usage.today(); return u.tokens + u.rough; };
  // Nothing of ours pops up at the top right on a computer (user 12-27): the light at the bottom right says it and stays lit. A phone has no such light
  const tell: Tell = (words, short, go, busy) => {
    if (p.lightUp && !Platform.isMobile) return p.lightUp(words, go, short, busy);
    const n = new Notice(words, 0); n.containerEl.addEventListener("click", go);
    return () => n.hide();
  };
  let many: ManyPapers | null = null, job: ManyJob | null = null, from: (() => void) | undefined; // (from = the menu it was opened from)
  const store = () => (many ??= new ManyPapers(app, papers, { aiOffPaths: () => p.settings.aiOffPaths, used: today }));
  const host = (b: Batch): ManyHost => ({
    app, papers, many: store(), mayAsk: () => p.aiService.manualAllowed(), plan: () => isProgram(p.settings.aiBackend),
    why: t => (t in TROUBLE ? TROUBLE[t as keyof typeof TROUBLE]() : aiErrorText(t).replace(/^TeX Lantern[：:]\s*/, "")),
    see: (path, id, at) => { const d = b.docs().find(x => x.path === path); if (d) void openSource(app, targetOf({ link: papers.link(d, id), page: at.page, spot: at.spot })); }, tell, quota: quotaLine(p.aiService.quota),
  });
  registerOutside(p); followFolders(p);
  const rereads = cardWays(p, papers, on, registerCards(p, { app, papers, on, ...(p.tasks ? { tasks: p.tasks } : {}), again: doc => void collect(app, papers, tell, doc, true), aiOff: () => p.settings.aiOffPaths }));

  /** One batch at a time: the one being worked on comes back. */
  const collectAll = (b: Batch, last: Last) => {
    if (job?.busy) { job.open(); if (job.batch.key !== b.key) p.lightUp?.(T(`正在整理「${job.batch.name}」，好了再整理这一批`, `Busy with “${job.batch.name}”: this one can follow when it is done`), () => job?.open()); return; }
    saveLocal(LAST, last);
    const mine = new ManyJob(host(b), b, () => { if (job === mine) job = null; if (!mine.left()) saveLocal(LAST, null); });
    job = mine; void mine.start();
  };
  const collectFolder = (f: TFolder, back?: () => void) => collectAll({ back, key: f.path, name: f.isRoot() ? T("整个笔记库", "The whole vault") : f.name, docs: () => pdfsOf(f).map(x => vaultDoc(app, x)) }, { folder: f.path });
  const collectFiles = async (paths: readonly string[], back?: () => void) => {
    const docs = (await Promise.all(paths.map(x => docAt(app, x)))).filter((d): d is Doc => !!d);
    if (!docs.length) { saveLocal(LAST, null); choose(T("这些 PDF 都不在原来的位置了，请重新选择。", "None of these PDFs is where it was: choose them again.")); return; }
    if (paths.length === 1) void collect(app, papers, tell, docs[0]);
    else collectAll({ back, key: paths.join("\n"), name: T(`选中的 ${docs.length} 份 PDF`, `The ${docs.length} PDFs you chose`), docs: () => docs, ...(docs.length < paths.length ? { note: T(`有 ${paths.length - docs.length} 份不在原来的位置了，先整理其余的。`, `${paths.length - docs.length} are not where they were: the others are done.`) } : {}) }, { files: [...paths] });
  };
  const lastOne = () => {
    const l = loadLocal<Last>(LAST);
    if (!l) return null;
    const f = "folder" in l ? app.vault.getAbstractFileByPath(l.folder) : null;
    if ("folder" in l && !(f instanceof TFolder)) return null;
    return { say: T("继续上次没整理完的", "Go on where you stopped"), run: () => { if (f instanceof TFolder) collectFolder(f, () => choose()); else if ("files" in l) void collectFiles(l.files, () => choose()); } };
  };
  const pick = () => void pickPdfs(true).then(paths => (paths.length ? collectFiles(paths, () => choose()) : undefined));
  const choose = (say = "") => new CollectModal(app, { say, pick, back: from, quota: quotaLine(p.aiService.quota), last: lastOne(), table: papers.cards().length ? () => void papers.openTable() : null }).open();
  // One that is being worked on comes back at once, as far as it is
  const window_ = (back?: () => void) => { from = back; if (job) job.open(); else (oneWaiting() ?? (() => choose()))(); };
  // (picking a file anywhere on the computer: only where there is one)
  p.openSources = null;
  Object.defineProperty(p, "openSources", { configurable: true, get: () => (Platform.isDesktopApp && on() ? window_ : null) });

  fromBox = (text, note) => {
    const links = [...text.matchAll(LINK)].map(m => m[1].trim());
    if (!links.length) return ALONE.test(text) ? T("整理哪一份？把 PDF 从左边的文件列表拖进这个框，或写成 [[文件名.pdf]]", "Which one? Drag a PDF from the file list into this box, or write [[its name.pdf]]") : null;
    if (!MEANT.test(text)) return null;
    if (links.length > 1) return T("这里一次整理一份；要整理很多，点右下角 TeX 里的「整理资料…」", "One at a time here; for many, use “Sort your sources…” in the menu of TeX at the bottom right");
    const f = app.metadataCache.getFirstLinkpathDest(links[0], note);
    if (!f) return T(`笔记库里没有 ${links[0]}`, `There is no ${links[0]} in this vault`);
    void collect(app, papers, tell, vaultDoc(app, f));
    return true;
  };
  p.register(() => { fromBox = null; job?.halt(); });
  p.registerEvent(app.workspace.on("file-menu", (menu, file) => {
    // One that has its card already: there it is, no AI needed (user 12-29)
    const card = p.settings.enabled && file instanceof TFile && PDF.test(file.name) ? papers.index().paths.get(file.path) : undefined;
    if (card) { menu.addItem(i => i.setTitle(T("打开资料卡片", "Open its card")).setIcon("library").setSection("action").onClick(() => void app.workspace.openLinkText(card.file.path, "", "tab"))); rereads(menu, card.file); return; }
    if (!on()) return;
    // Many at once: on a computer only
    if (Platform.isDesktopApp && file instanceof TFolder && holdsPdf(file)) menu.addItem(i => i.setTitle(T("整理成表格", "Sort its PDFs into a table")).setIcon("table").setSection("action").onClick(() => collectFolder(file)));
    if (file instanceof TFile && PDF.test(file.name)) menu.addItem(i => i.setTitle(word()).setIcon("library").setSection("action").onClick(() => void collect(app, papers, tell, vaultDoc(app, file))));
  }));
  p.addCommand({ id: "collect-source", name: T("把这份 PDF 整理成资料卡片", "Make a card of this PDF"), checkCallback: checking => {
    const f = app.workspace.getActiveFile(), ok = !!f && PDF.test(f.name) && on();
    if (ok && !checking) void collect(app, papers, tell, vaultDoc(app, f));
    return ok;
  } });
  return papers;
}
