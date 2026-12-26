// What the top row and ⋯ of a discussion tab do in the workspace (opened by talk-tab-open.ts).
import { Notice, type WorkspaceLeaf } from "obsidian";
import { EditorView } from "@codemirror/view";
import { T } from "../i18n";
import { getProvider } from "../ai/providers";
import { placeWords } from "../editor/panel-dom";
import { openTalk } from "../editor/talk-ui";
import { openTask } from "../editor/task-marks";
import { talkNoteName, talkNoteText } from "./note-talks";
import { TalkTabs, isFree, nameOf } from "./talk-tabs";
import { RecentTalksModal } from "../ui/recent-talks";
import { type TalkTabState } from "../ui/talk-tab";
import type { RowActs } from "../ui/talk-tab-parts";
import { type TabPlugin, cmOf } from "./talk-tab-open";

export interface TabWorld {
  p: TabPlugin; tabs: TalkTabs;
  /** Where the discussion is in an open note. */
  place: (talk: number) => { view: EditorView; to: number } | null;
  leafOf: (talk: number) => WorkspaceLeaf | undefined;
  openNote: (path: string, show?: boolean) => Promise<EditorView | null>;
  openKept: (key: string) => void;
  open: (state: TalkTabState) => void;
  redrawAll: () => void;
  /** The note you were last in ("" = none open). */
  lastNote: () => string;
}

export function rowActs({ p, tabs, place, leafOf, openNote, openKept, open, redrawAll, lastNote }: TabWorld): Omit<RowActs, "rename"> {
  const app = p.app;
  return {
    jump: talk => void (async () => {
      let at = place(talk);
      if (!at) { const note = p.tasks.talks.get(talk)?.note; if (note && !isFree(note)) { await openNote(note, true); await new Promise(r => window.setTimeout(r, 300)); at = place(talk); } }
      if (!at) return;
      const leaf = app.workspace.getLeavesOfType("markdown").find(l => cmOf(l) === at?.view);
      if (leaf) await app.workspace.revealLeaf(leaf);
      const line = at.view.state.doc.lineAt(Math.min(at.to, at.view.state.doc.length));
      at.view.dispatch({ selection: { anchor: at.to }, effects: [openTask.of(null), EditorView.scrollIntoView(at.to, { y: "center" })], userEvent: "select.panel" });
      at.view.focus();
      // The text there is lit for a moment, so the eye finds it
      window.setTimeout(() => { const dom = at?.view.domAtPos(line.from).node, el = (dom?.nodeType === 1 ? dom as HTMLElement : dom?.parentElement)?.closest(".cm-line"); el?.addClass("tl-flash"); window.setTimeout(() => el?.removeClass("tl-flash"), 1600); }, 60);
    })(),
    link: talk => {
      const r = tabs.link(talk);
      new Notice(r === "busy" ? T("这一轮还在回答：好了以后再关联", "Still answering: link it once the answer is back") : r === "nowhere" ? T("先在一篇笔记里把光标放到要关联的地方", "First put the cursor where it goes, in a note") : r === "no" ? T("没能关联到这篇笔记", "Could not link it to that note") : T("已关联到「", "Linked to “") + nameOf(tabs.whereOf(r, p.tasks.history.keyOf(r)).note) + T("」", "”"));
    },
    placeOf: talk => { const at = place(talk); return at ? placeWords(at.view.state, at.to) : ""; },
    lastNote,
    openNote: path => void openNote(path, true),
    saveNote: talk => {
      const d = p.tasks.talks.get(talk), key = p.tasks.history.keyOf(talk), rec = key ? p.tasks.history.store.get(key) : undefined;
      if (!d?.rounds.length) return;
      const from = isFree(d.note) ? "" : d.note, name = talkNoteName(rec?.title || d.rounds[0].request);
      const dir = from.includes("/") ? from.slice(0, from.lastIndexOf("/") + 1) : "";
      let path = `${dir}${name}.md`;
      for (let i = 2; app.vault.getAbstractFileByPath(path); i++) path = `${dir}${name} ${i}.md`;
      void app.vault.create(path, talkNoteText(d.rounds, from, rec?.startedAt ?? Date.now())).then(() => new Notice(T("已存为笔记：", "Saved as a note: ") + path), () => new Notice(T("没能存成笔记", "Could not save it as a note")));
    },
    keep: talk => { tabs.keep(talk); redrawAll(); },
    inline: talk => { const at = place(talk), leaf = leafOf(talk); leaf?.detach(); window.setTimeout(() => { if (!at) return; at.view.dispatch({ selection: { anchor: at.to }, effects: [openTalk.of(talk), EditorView.scrollIntoView(at.to, { y: "center" })] }); at.view.focus(); }, 0); },
    recent: () => new RecentTalksModal(app, p.tasks, k => openKept(k.key)).open(),
    newTalk: temp => open({ fresh: temp ? "temp" : "new" }),
    aiName: () => getProvider(p.settings.aiBackend)?.name ?? "AI",
  };
}
