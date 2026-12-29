// The Obsidian side of sources (services/source-find.ts): reading a note, seeing that it changed, and opening it with
// a sentence lit up, the way Obsidian's own search does it.
import { type App, MarkdownView, Notice, type Plugin, TFile, type WorkspaceLeaf, stripHeadingForLink } from "obsidian";
import { EditorView } from "@codemirror/view";
import { aiOffFor } from "../context/privacy";
import { T } from "../i18n";
import { pageOf } from "../papers/cite";
import { cardLink } from "../papers/card";
import { isOutside, targetOf } from "../papers/link";
import { faceOf, propsOf } from "./card-face";
import { docTexts, isDoc } from "./doc-parts";
import { openSource } from "./outside";
import { noteTrouble } from "../platform/trouble";
import type { CoachSettings } from "../settings/settings";
import { NumbersModal } from "../ui/numbers-modal";
import { StaleModal } from "../ui/stale-modal";
import type { PlaceHost } from "./source-find";

/** What Obsidian lights up a found place with, in either view. */
const LIT = ".is-flashing, .obsidian-search-match-highlight, .search-highlight > div, mark.search-highlight";
/** It is looked for this long after the note opened (ms); a long note takes a moment to draw. */
const LOOK = [250, 700];

const cmOf = (leaf: WorkspaceLeaf): EditorView | null => (leaf.view instanceof MarkdownView ? (leaf.view.editor as unknown as { cm?: EditorView }).cm ?? null : null);

/** A note was changed, renamed or deleted, or another tab is looked at: what is on screen about sources looks again. */
export function watchNotes(p: Pick<Plugin, "app" | "registerEvent" | "registerEditorExtension">, sources: { again(): void }) {
  let t = 0;
  const soon = () => { window.clearTimeout(t); t = window.setTimeout(() => sources.again(), 300); };
  // While you type, not only once the file is saved (that is a few seconds later)
  p.registerEditorExtension(EditorView.updateListener.of(u => { if (u.docChanged) soon(); }));
  p.registerEvent(p.app.vault.on("modify", soon));
  p.registerEvent(p.app.vault.on("delete", soon));
  p.registerEvent(p.app.vault.on("rename", soon));
  p.registerEvent(p.app.workspace.on("active-leaf-change", soon));
}

export function sourceHost(getApp: () => App, settings: () => CoachSettings): Required<Omit<PlaceHost, "settings">> {
  const off = (path: string) => aiOffFor(path, settings().aiOffPaths), fileAt = (path: string) => { const f = getApp().vault.getAbstractFileByPath(path); return f instanceof TFile ? f : null; };
  /** A tab that shows this note (one not looked at since the start is not loaded yet: it only knows its path). */
  const leafOf = (path: string) => {
    const all = getApp().workspace.getLeavesOfType("markdown").filter(l => (l.view instanceof MarkdownView ? l.view.file?.path : l.getViewState().state?.file) === path);
    return all.find(l => l.view instanceof MarkdownView) ?? all[0];
  };
  /**
   * The text as you see it: what you typed a moment ago may not be in the file yet. A tab being edited first: the
   * editor behind a tab in reading view is not kept up, what that one shows is.
   */
  const openDoc = (path: string): { toString(): string } | undefined => {
    const all = getApp().workspace.getLeavesOfType("markdown").filter(l => l.view instanceof MarkdownView && l.view.file?.path === path), l = all.find(x => (x.view as MarkdownView).getMode() === "source");
    return (l && cmOf(l)?.state.doc) ?? (all[0]?.view as MarkdownView | undefined)?.getViewData();
  };
  const readNote = async (path: string): Promise<string | null> => {
    if (isDoc(path)) return await docTexts()?.text(path) ?? null;
    const f = off(path) ? null : fileAt(path);
    if (!f) return null;
    const raw = openDoc(path)?.toString() ?? await getApp().vault.cachedRead(f);
    return faceOf(getApp(), f, raw)?.text ?? raw;
  };
  /** A sentence of a card of 整理资料 stands on a page of its document: there it goes. What you wrote on the card is a place in the note, like any other. */
  const cardPlace = async (f: TFile, at: [number, number][]): Promise<{ page: string } | [number, number][]> => {
    const raw = (openDoc(f.path)?.toString() ?? await getApp().vault.cachedRead(f)).replace(/\r\n?/g, "\n"), face = faceOf(getApp(), f, raw), page = face && at[0][0] < face.body ? pageOf(face.text.slice(0, face.body), at[0][0]) : null;
    return page ? { page } : face ? at.map(([a, b]) => [a - face.body + face.raw, b - face.body + face.raw]) : at;
  };

  /** Lit up by Obsidian? If not (another version of it), scrolled there and lit by us. */
  const sureLit = (leaf: WorkspaceLeaf, at: [number, number], tries = LOOK) => window.setTimeout(() => {
    if (leaf.view.containerEl.querySelector(LIT)) return;
    if (tries.length > 1) { sureLit(leaf, at, tries.slice(1)); return; }
    const cm = cmOf(leaf), md = leaf.view instanceof MarkdownView ? leaf.view : null;
    if (!cm || !md || md.getMode() !== "source" || at[1] > cm.state.doc.length) return;
    cm.dispatch({ effects: EditorView.scrollIntoView(at[0], { y: "center" }) });
    window.setTimeout(() => {
      for (let pos = at[0]; pos <= at[1];) {
        const line = cm.state.doc.lineAt(pos), node = cm.domAtPos(line.from).node, el = (node.nodeType === Node.ELEMENT_NODE ? node as HTMLElement : node.parentElement)?.closest(".cm-line");
        el?.addClass("tl-flash");
        window.setTimeout(() => el?.removeClass("tl-flash"), 1600);
        pos = line.to + 1;
      }
    }, 60);
  }, tries[0]);

  const show = async (path: string, to: { at?: [number, number][]; heading?: string }) => {
    if (isDoc(path)) {
      const page = Number(/\d+/.exec(to.heading ?? "")?.[0]) || 0; // (it cannot be read now: the page said on its row)
      await openSource(getApp(), (to.at?.length && await docTexts()?.target(path, to.at[0])) || targetOf({ link: path, page }));
      return;
    }
    const { workspace } = getApp(), f = fileAt(path), open = leafOf(path);
    if (!f) return;
    if (to.at?.length) { const p = await cardPlace(f, to.at); if (!Array.isArray(p)) { await openSource(getApp(), p.page, path); return; } to = { ...to, at: p }; }
    // A note that is open already is shown in its own tab, never in a second one
    if (open) { await workspace.revealLeaf(open); workspace.setActiveLeaf(open, { focus: true }); }
    const content = to.at?.length ? (openDoc(path)?.toString() ?? await getApp().vault.cachedRead(f)).replace(/\r\n?/g, "\n") : undefined;
    if (to.at?.length && content !== undefined) {
      const leaf = open ?? workspace.getLeaf("tab");
      await leaf.openFile(f, { active: true, eState: { match: { content, matches: to.at } } });
      sureLit(leaf, to.at[0]);
    } else await workspace.openLinkText(path + (to.heading ? "#" + stripHeadingForLink(to.heading) : ""), "", open ? false : "tab");
  };

  return {
    readNote,
    openText: path => { const raw = off(path) ? undefined : openDoc(path)?.toString(), f = fileAt(path); return raw !== undefined && f ? faceOf(getApp(), f, raw)?.text ?? raw : raw; },
    docOfCard: path => { const f = fileAt(path), to = f && cardLink(propsOf(getApp(), f)); return !f || !to ? null : isOutside(to.link) ? to.link : getApp().metadataCache.getFirstLinkpathDest(to.link, f.path)?.path ?? ""; },
    askStale: a => new StaleModal(getApp(), a).open(),
    askNumbers: a => new NumbersModal(getApp(), a).open(),
    noteStamp: path => { if (isDoc(path)) return docTexts()?.stamp(path) ?? null; const f = fileAt(path); return f ? openDoc(path) ?? `${f.stat.mtime}:${f.stat.size}` : null; },
    openLink: link => { openSource(getApp(), link).catch((e: unknown) => noteTrouble("source-open", e)); },
    showPlace: (path, to) => {
      if (to.say === "gone") { new Notice(T("这篇笔记已经不在了", "This note does not exist any more")); return; }
      if (to.say === "changed") new Notice(T("原文改过了，找不到当时那一句", "The note was changed: that sentence is not there any more"));
      if (to.say === "many") new Notice(T(`这句话在笔记里有 ${to.at?.length ?? 2} 处`, `This sentence stands in the note ${to.at?.length ?? 2} times`));
      show(path, to).catch((e: unknown) => noteTrouble("source-open", e));
    },
  };
}
