// PDFs that stay where they are on this computer (0.5.5 整理资料): you pick them in the system's own window, a link opens
// the page inside Obsidian. A link names the content, never a path. It opens only a file you picked yourself on this
// computer, and only while its content is that very one: no link in a note can make the plugin open anything else.
import { type App, FileSystemAdapter, Notice, Platform, type Plugin, TFile } from "obsidian";
import { EditorView } from "@codemirror/view";
import { T } from "../i18n";
import { ACTION, SOURCE_LINKS, foundLink, isOutside, readOutside, targetOf } from "../papers/link";
import { node } from "../platform/node";
import { inEveryWindow, targetOfEvent } from "../platform/every-window";
import { PAGE_VIEW, PageView } from "../ui/page-view";
import { isOfCard, lostPdf, outsideDoc } from "./lost-pdf";
import { type Doc, computerDoc, keepPlace, vaultDoc, whereIs } from "./pdf-docs";
import { fingerprint, openPdf } from "./pdf-file";

/** The link under a click while a note is being edited: there it is only words. One whose address shows is being written: only with Ctrl. */
function inText(at: Element, ctrl: boolean, lost: (link: string) => boolean): string {
  const el = at.closest<HTMLElement>(".cm-link, .cm-hmd-internal-link"), view = el && EditorView.findFromDOM(el);
  if (!el || !view) return "";
  const pos = view.posAtDOM(el), line = view.state.doc.lineAt(pos), m = [...line.text.matchAll(SOURCE_LINKS())].find(x => line.from + x.index <= pos && pos <= line.from + x.index + x[0].length), f = m && foundLink(m);
  if (!f || (!isOutside(f.link) && !lost(f.link)) || (!ctrl && el.closest(".cm-line")?.textContent?.includes(f.link))) return "";
  return targetOf(f);
}

/** The system's own window for choosing files: their places on this computer ([] = none chosen). */
export function pickPdfs(many: boolean): Promise<string[]> {
  return new Promise(done => {
    const input = createEl("input", { type: "file", attr: { accept: ".pdf,application/pdf", ...(many ? { multiple: "" } : {}) } });
    input.addEventListener("cancel", () => done([]));
    input.addEventListener("change", () => {
      const place = node.electron().webUtils, list = Array.from(input.files ?? []).map(f => place?.getPathForFile(f) ?? (f as File & { path?: string }).path ?? "").filter(p => /\.pdf$/i.test(p));
      if (!list.length && input.files?.length) new Notice(T("没能打开：只能选 PDF 文件，而且要在这台电脑上", "Could not be opened: only PDF files on this computer can be chosen"), 6000);
      done(list);
    });
    input.click();
  });
}
/** A file of this computer as a document: one that is in this vault is one of the vault, with its ordinary link. */
export async function docAt(app: App, path: string): Promise<Doc | null> {
  const root = app.vault.adapter instanceof FileSystemAdapter ? app.vault.adapter.getBasePath() : "", at = node.path(), inside = root && at.relative(root, path);
  if (inside && !inside.startsWith("..") && !at.isAbsolute(inside)) { const f = app.vault.getAbstractFileByPath(inside.split(at.sep).join("/")); if (f instanceof TFile) return vaultDoc(app, f); }
  return computerDoc(path);
}

/** Opens a link of a card: Obsidian's own to a page of a PDF of the vault, ours to one outside. */
export async function openSource(app: App, target: string, from = ""): Promise<void> {
  const to = readOutside(target);
  if (!to) { 
    if (isOutside(target)) return;
    const [link, ...at] = target.split("#");
    if (/\.pdf$/i.test(link) && !app.metadataCache.getFirstLinkpathDest(link, from)) {
      // It has another name now, or is gone (Obsidian would make an empty note of that name)
      const f = await lostPdf(app, link);
      if (!f) { new Notice(T(`找不到「${link}」：可能被删掉了，或还没同步过来`, `“${link}” is not there: deleted, or not synced yet`), 6000); return; }
      target = [f.path, ...at].join("#");
    }
    await app.workspace.openLinkText(target, from, "tab");
    return;
  }
  // One that is open already turns to that page
  const had = app.workspace.getLeavesOfType(PAGE_VIEW).find(l => (l.getViewState().state as { id?: string } | undefined)?.id === to.id), leaf = had ?? app.workspace.getLeaf("tab");
  await leaf.setViewState({ type: PAGE_VIEW, active: true, state: { ...to } });
  await app.workspace.revealLeaf(leaf);
  if (leaf.view instanceof PageView) leaf.view.focusPage();
}

const TROUBLE = { password: () => T("这份 PDF 有密码，打不开", "This PDF has a password: it could not be opened"), broken: () => T("这份 PDF 打不开，文件可能坏了", "This PDF cannot be opened: it may be damaged"), off: () => T("这个版本的 Obsidian 读不了 PDF，请先更新 Obsidian", "This Obsidian cannot read PDFs: update it first") };

export function registerOutside(p: Plugin) {
  const { app } = p, here = Platform.isDesktopApp;
  p.registerView(PAGE_VIEW, leaf => new PageView(leaf, {
    open: async id => {
      if (!here) return T("这份 PDF 放在你的电脑上，没有放进笔记库，手机和平板打不开。卡片里的原文句子还在。", "This PDF is on your computer, not in the vault: a phone or tablet cannot open it. The quoted sentences are on its card.");
      const doc = await outsideDoc(id);
      if (!whereIs(id)) return T("这台电脑上还不知道这份 PDF 在哪里。找到它一次，以后就能直接打开。", "This computer does not know yet where this PDF is. Show it once, and it opens from then on.");
      if (!doc) return T("这份 PDF 不在原来的位置了，那个文件夹里也没有内容一样的，可能被移动或删掉了。", "This PDF is not where it was, nor under another name in that folder: it may have been moved or deleted.");
      const pdf = await openPdf(await doc.data()).catch(() => "broken" as const);
      if (typeof pdf === "string") return TROUBLE[pdf]();
      if (pdf.id !== id) { pdf.close(); return T("原来位置上的 PDF 内容变了，和整理时读的不是同一份，页码可能对不上。", "The PDF at that place has other content now than the one that was read: its pages may not fit."); }
      return pdf;
    },
    ...(here ? {
      find: async (id: string, name: string) => {
        const [path] = await pickPdfs(false), doc = path ? await computerDoc(path) : null;
        if (!doc) return null;
        if (await fingerprint(await doc.data()) !== id) return T(`你选的「${doc.name}」和整理时读的「${name}」内容不一样，没有换。`, `The content of “${doc.name}” is not that of “${name}”, the one that was read: nothing was changed.`);
        keepPlace(id, doc.path);
        return true;
      },
      system: (id: string) => { const path = whereIs(id); if (path) void node.electron().shell.openPath(path).then(why => { if (why) new Notice(T("电脑上的程序没能打开它：", "Your PDF program could not open it: ") + why, 8000); }); },
    } : {}),
  }));
  // A click on such a link in the table, on a card or in a note shown for reading: here at once, not around by way of the system
  /** A PDF of a card that has another name now: Obsidian knows no such file. */
  const lost = (link: string) => { const to = link.split("#")[0]; return /\.pdf$/i.test(to) && !/^\w+:/.test(to) && !app.metadataCache.getFirstLinkpathDest(to, app.workspace.getActiveFile()?.path ?? "") && isOfCard(app, to); };
  const onClick = (e: MouseEvent) => {
    const to = targetOfEvent(e), at = e.button !== 0 ? null : to?.closest("[data-href], a[href]"), link = at?.getAttribute("data-href") ?? at?.getAttribute("href") ?? (to && !e.button ? inText(to, e.ctrlKey || e.metaKey, lost) : "");
    if (!isOutside(link) && !lost(link)) return;
    e.preventDefault(); e.stopPropagation();
    void openSource(app, link);
  };
  inEveryWindow(p, "click", onClick, true);
  p.registerObsidianProtocolHandler(ACTION, q => void openSource(app, `obsidian://${ACTION}?id=${q.id ?? ""}&name=${encodeURIComponent(q.name ?? "")}&page=${q.page ?? ""}&at=${q.at ?? ""}`));
}
