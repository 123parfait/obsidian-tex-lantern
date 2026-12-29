// Where discussion tabs open, and what their buttons do in the workspace (stage 3 S7, user's rules 12-20):
//   first one from a note        a split to the right of that note
//   another one                  a new tab next to the discussion tabs there are (wherever you dragged them)
//   the same one again           its tab comes to the front (never two tabs of one discussion)
//   新的讨论 from the palette     a new tab where you are
//   a narrow window, a phone     a new tab where you are
// Obsidian's own layout does the rest (drag beside, below, out into a window); there is no split of our own.
import { type App, MarkdownView, Menu, Notice, Platform, type Plugin, TFile, type WorkspaceLeaf, addIcon } from "obsidian";
import { EditorView } from "@codemirror/view";
import lantern from "../../assets/bunny/lantern.svg";
import { T } from "../i18n";
import { platform } from "../platform";
import type { TalkBlockHost } from "../editor/talk-block";
import { talkAnchors } from "../editor/talk-anchors";
import { setTabHooks } from "../editor/talk-tab-reg";
import { foldTalk } from "../editor/talk-ui";
import { taskMarks } from "../editor/task-marks";
import { TalkTabs } from "./talk-tabs";
import { rowActs } from "./talk-tab-acts-host";
import type { TaskService } from "./task-service";
import type { CoachSettings } from "../settings/settings";
import { setKeptOpener } from "../ui/recent-talks";
import { TALK_ICON, TALK_VIEW, TalkTabView, type TalkTabState } from "../ui/talk-tab";

/** Narrower than this, a discussion opens as a tab where you are, not in a split beside the note. */
const NARROW = 900;

export interface TabPlugin extends Plugin { tasks: TaskService; settings: CoachSettings }

export const cmOf = (leaf: WorkspaceLeaf): EditorView | null => {
  const v = leaf.view instanceof MarkdownView ? leaf.view : null;
  return ((v?.editor as unknown as { cm?: EditorView } | undefined)?.cm) ?? null;
};
const noteOfView = (app: App, view: EditorView) => app.workspace.getLeavesOfType("markdown").map(l => (cmOf(l) === view ? (l.view as MarkdownView).file?.path : undefined)).find(Boolean) ?? "";

/** Its note, in the background (a tab next to the notes you have open): resolves to its editor. */
export async function openNoteIn(app: App, path: string, show = false): Promise<EditorView | null> {
  const open = app.workspace.getLeavesOfType("markdown").find(l => (l.view as MarkdownView).file?.path === path);
  if (open) { if (show) await app.workspace.revealLeaf(open); return cmOf(open); }
  const f = app.vault.getAbstractFileByPath(path);
  if (!(f instanceof TFile)) return null;
  const back = app.workspace.getMostRecentLeaf(), md = app.workspace.getLeavesOfType("markdown")[0];
  if (md) app.workspace.setActiveLeaf(md, { focus: false });
  const leaf = md ? app.workspace.getLeaf("tab") : app.workspace.getLeaf("split", "vertical");
  await leaf.openFile(f, { active: show });
  if (!show && back) app.workspace.setActiveLeaf(back, { focus: true });
  return cmOf(leaf);
}

/** A few choices as a menu, under the button you pressed (it has the focus), else where you last pressed. */
function chooser(p: TabPlugin) {
  let at = { x: 0, y: 0 }, held = false;
  const watch = (w: Window) => {
    p.registerDomEvent(w, "pointerdown", e => { at = { x: e.clientX, y: e.clientY }; held = e.pointerType === "mouse"; }, true);
    p.registerDomEvent(w, "pointerup", () => { held = false; }, true);
  };
  watch(window);
  p.registerEvent(p.app.workspace.on("window-open", (_, w) => watch(w)));
  return (items: string[], pick: (i: number) => void) => {
    const m = new Menu(), b = activeDocument.activeElement, r = b && b.closest(".tl-tab-view") ? b.getBoundingClientRect() : null;
    items.forEach((t, i) => m.addItem(it => it.setTitle(t).onClick(() => pick(i))));
    const show = () => { m.showAtPosition(r ? { x: r.left, y: r.bottom + 4 } : at, activeDocument); };
    // (the button acts on the press: opened now, the mouse let go would close the menu again)
    if (held) activeWindow.addEventListener("click", () => window.setTimeout(show, 0), { once: true, capture: true }); else show();
  };
}

export function registerTalkTabs(p: TabPlugin, base: TalkBlockHost) {
  const app = p.app;
  addIcon(TALK_ICON, lantern.replace(/^<svg[^>]*>/, '<g transform="scale(4.1667)" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">').replace(/<\/svg>\s*$/, "</g>"));
  let lastEditor: EditorView | null = null;
  p.registerEvent(app.workspace.on("active-leaf-change", leaf => { const cm = leaf ? cmOf(leaf) : null; if (cm) lastEditor = cm; }));
  const tabs = new TalkTabs(p.tasks, { noteOf: v => noteOfView(app, v), lastEditor: () => (lastEditor && lastEditor.dom.isConnected ? lastEditor : null),
    say: text => new Notice(text), copy: text => void navigator.clipboard?.writeText(text),
    viewOf: note => { const l = app.workspace.getLeavesOfType("markdown").find(x => (x.view as MarkdownView).file?.path === note); return l ? cmOf(l) : null; },
    showNote: note => void openNote(note, true),
    choose: chooser(p) });
  const views = () => app.workspace.getLeavesOfType(TALK_VIEW).filter(l => l.view instanceof TalkTabView);
  const leafOf = (talk: number) => views().find(l => (l.view as TalkTabView).talk === talk);
  const redraw = (talk: number | undefined) => { if (talk !== undefined) p.tasks.places.redraw(talk); };

  const openNote = (path: string, show = false) => openNoteIn(app, path, show);
  const place = (talk: number): { view: EditorView; to: number } | null => {
    const view = tabs.viewFor(talk);
    if (!view) return null;
    const m = view.state.field(taskMarks, false)?.find(x => p.tasks.board.get(x.id)?.talk === talk), a = view.state.field(talkAnchors, false)?.find(x => x.talk === talk);
    const to = m?.to ?? a?.to;
    return to === undefined ? null : { view, to };
  };

  const open = async (state: TalkTabState, where: "note" | "here") => {
    const at = state.talk !== undefined ? leafOf(state.talk) : undefined;
    if (at) { await app.workspace.revealLeaf(at); app.workspace.setActiveLeaf(at, { focus: true }); return; }
    const narrow = Platform.isMobile || platform.touch || window.innerWidth < NARROW, others = views();
    let leaf: WorkspaceLeaf;
    if (where === "here" || narrow) leaf = app.workspace.getLeaf("tab");
    else if (others.length) { app.workspace.setActiveLeaf(others[others.length - 1], { focus: false }); leaf = app.workspace.getLeaf("tab"); }
    else leaf = app.workspace.getLeaf("split", "vertical");
    await leaf.setViewState({ type: TALK_VIEW, active: true, state: { ...state } });
    await app.workspace.revealLeaf(leaf);
    if (state.talk !== undefined) { const v = tabs.viewFor(state.talk); v?.dispatch({ effects: foldTalk.of(state.talk) }); }
  };
  const openTalkTab = (talk: number) => { const key = p.tasks.history.keyOf(talk); void open({ talk, ...(key ? { key } : {}) }, "note"); };
  setTabHooks({ has: talk => !!leafOf(talk), reveal: talk => { const l = leafOf(talk); if (l) { void app.workspace.revealLeaf(l); app.workspace.setActiveLeaf(l, { focus: true }); } }, open: openTalkTab, close: talk => leafOf(talk)?.detach() });

  /** A follow-up typed while its note is closed: the note opens in the background, then it goes. */
  const host: TalkBlockHost = { ...tabs.host(base), followUp: (v, talk, text, pics, quote, files) => {
    if (tabs.viewFor(talk) || tabs.floating(talk)) return tabs.host(base).followUp(v, talk, text, pics, quote, files);
    const note = p.tasks.talks.get(talk)?.note, h = p.tasks.history, key = h.nameOf(talk), f = p.tasks.follow;
    if (!note) return "no";
    void openNote(note).then(view => window.setTimeout(() => {
      const now = (key && (h.talkOf(key) ?? h.wasTalk(key))) || talk; // it may go on under another number by now
      const went = view ? f.followUp(tabs.viewFor(now), now, text, pics, quote, files) : "no";
      if (went !== "sent" && went !== "queued") { f.keep(now, { text, ...(pics ? { pics } : {}), ...(quote ? { quote } : {}), ...(files ? { files } : {}) }); new Notice(T("原文没能打开：问题留在输入框里", "Its note could not be opened: your question stays in the box")); }
    }, 300));
    return "queued";
  } };

  /** A kept discussion from 最近的讨论 that has no place to go to (new ones, lost ones) opens in its tab. */
  const openKept = async (key: string) => {
    const talk = tabs.live(key);
    await open({ key, ...(talk !== undefined ? { talk } : {}) }, "note");
  };

  const acts = rowActs({ p, tabs, place, leafOf, openNote, openKept: key => void openKept(key), open: state => void open(state, "here"), redrawAll: () => views().forEach(l => (l.view as TalkTabView).draw()),
    lastNote: () => { const v = lastEditor && lastEditor.dom.isConnected ? lastEditor : null; return v ? noteOfView(app, v) : ""; } });
  p.registerView(TALK_VIEW, leaf => new TalkTabView(leaf, { tabs, host, pet: () => p.settings.aiPet, acts, closed: talk => tabs.closed(talk), changed: redraw }));
  p.addCommand({ id: "new-discussion", name: T("新的讨论（不建笔记）", "New discussion (no note made)"), callback: () => void open({ fresh: "new" }, "here") });
  p.addCommand({ id: "new-temp-discussion", name: T("新的临时讨论（关闭后不保存）", "New temporary discussion (not kept when closed)"), callback: () => void open({ fresh: "temp" }, "here") });
  setKeptOpener(key => void openKept(key));
  p.register(() => { setTabHooks(null); setKeptOpener(null); });
  return { openKept };
}
