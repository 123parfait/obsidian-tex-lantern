// Commands about discussions: recent ones, search, this note's panel, old request lines, AI traces, the lamps.
import { Editor, Notice, editorInfoField } from "obsidian";
import { EditorView } from "@codemirror/view";
import type { PluginContext } from "./plugin-context";
import { T } from "./i18n";
import { RecentTalksModal } from "./ui/recent-talks";
import { OldRequestsModal } from "./ui/old-requests-modal";
import { oldTools } from "./services/old-lines";
import { ctlOf, phoneSized } from "./editor/ready-panel";
import { LAMP_SHOWS, lampShowLabel, redrawLamps } from "./editor/lamps";
import { togglePast } from "./editor/ready-panel";
import { toggleTraces } from "./editor/trace-mark";
import { setSearchOpener } from "./editor/search-key";
import { TalkSearchModal } from "./ui/talk-search";
import { TALK_ICON } from "./ui/talk-tab";
import { lampsIn } from "./services/task-hosts";

export function registerTalkCommands(plugin: PluginContext) {
  // Deep discussions kept on this device: search, then back to the place of one
  plugin.addCommand({
    id: "recent-discussions",
    name: T("最近的讨论", "Recent discussions"),
    callback: () => new RecentTalksModal(plugin.app, plugin.tasks).open(),
  });
  // Request lines left by versions before 0.5.3: listed first, tidied only when you say so (a discussion on one stays
  // as a discussion), one undo brings the text back
  plugin.addCommand({
    id: "clean-old-requests",
    name: T("整理旧的请求行（;; / ;;;）", "Tidy up old request lines (;; / ;;;)"),
    editorCallback: (editor: Editor) => {
      const view = (editor as unknown as { cm?: EditorView }).cm;
      if (view) new OldRequestsModal(plugin.app, view, plugin.settings.askTrigger, oldTools(plugin.tasks)).open();
    },
  });
  // The panel of this note's ready discussions, also when none of them is out of sight (the bubble only offers it then)
  plugin.addCommand({
    id: "open-ready-panel",
    name: T("打开讨论好了的面板", "Open the panel of ready discussions"),
    editorCallback: (editor: Editor) => {
      const view = (editor as unknown as { cm?: EditorView }).cm, c = view ? ctlOf(view) : undefined;
      if (view && phoneSized(view)) { new Notice(T("手机上不用并排面板：点「讨论好了」的提醒就会跳过去", "No side-by-side panel on a phone: tap the “ready” reminder to go there")); return; }
      c?.open();
      if (!c?.state.open) new Notice(T("这篇笔记里还没有讨论好了", "No discussion of this note is ready yet"));
    },
  });
  // 「本篇的讨论」: the one panel under the note (open / close): the columns when something is ready, else the list
  plugin.addCommand({
    id: "note-discussions",
    name: T("本篇的讨论（正在想、好了、以前的）", "This note's discussions (working, ready, earlier)"),
    editorCallback: (editor: Editor) => {
      const view = (editor as unknown as { cm?: EditorView }).cm;
      if (view) togglePast(view);
    },
  });
  // 讨论搜索 (spec v0.9 T6): also the lantern key (Alt+/) with nothing selected
  const search = (view: EditorView | null, back?: () => void) => new TalkSearchModal(plugin.app, plugin.tasks, view, view?.state.field(editorInfoField, false)?.file?.path ?? "", lampsIn, back).open();
  setSearchOpener(search);
  plugin.register?.(() => setSearchOpener(null));
  plugin.addCommand({
    id: "search-discussions",
    name: T("讨论搜索（本篇 / 全部）", "Search discussions (this note / all)"),
    // the lantern: on a phone's toolbar above the keyboard, 🏮 opens this list (spec v0.9: one at a time, back to its place)
    icon: TALK_ICON,
    callback: () => { const ed = plugin.app.workspace.activeEditor?.editor as unknown as { cm?: EditorView } | undefined; search(ed?.cm ?? null); },
  });
  // AI 痕迹 (spec v0.9 T5): hidden unless asked for; the bar above the note says 待核对 / 全部
  plugin.addCommand({
    id: "ai-traces",
    name: T("查看 AI 痕迹（开 / 关）", "Show AI traces (on / off)"),
    editorCallback: (editor: Editor) => {
      const view = (editor as unknown as { cm?: EditorView }).cm;
      if (view) toggleTraces(view);
    },
  });
  // 灯痕: all → only what is still open → none → all (the same choice as in the menu of the light at the bottom right)
  plugin.addCommand({
    id: "discussion-marks",
    name: T("切换灯痕：全部 / 没处理完的 / 不显示", "Switch lantern marks: all / still open / none"),
    callback: async () => {
      const s = plugin.settings;
      s.lampShow = LAMP_SHOWS[(LAMP_SHOWS.indexOf(s.lampShow) + 1) % LAMP_SHOWS.length];
      await plugin.saveNow();
      redrawLamps(plugin.tasks.places.views);
      new Notice(T("灯痕：", "Lantern marks: ") + lampShowLabel(s.lampShow));
    },
  });
}
