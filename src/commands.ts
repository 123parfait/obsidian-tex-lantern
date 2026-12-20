// Commands in the command palette (keys can be changed under Settings → Hotkeys).
import { Editor, Notice } from "obsidian";
import { EditorView } from "@codemirror/view";
import type { PluginContext } from "./plugin-context";
import { T } from "./i18n";
import { platform } from "./platform";
import { AiSetupModal } from "./ui/ai-setup";
import { HabitsModal } from "./ui/habits-modal";
import { RecentTalksModal } from "./ui/recent-talks";
import { checkNext } from "./editor/line-check";
import { ctlOf, phoneSized } from "./editor/ready-panel";

export function registerCommands(plugin: PluginContext) {
  // On every device (on a phone it can go on the toolbar above the keyboard): it only works once an AI is chosen
  plugin.addCommand({
    id: "ai-suggest",
    name: T("AI 补全 / 把白话变成公式", "AI complete / plain words to formula"),
    editorCallback: (editor: Editor) => {
      const view = (editor as unknown as { cm?: EditorView }).cm;
      if (view) void plugin.aiSuggest(view);
    },
  });
  // An AI answer whose place was lost (the note changed while it was closed): at the cursor, Tab puts it in
  plugin.addCommand({
    id: "bring-back-ai-answer",
    name: T("找回最近的 AI 答案", "Bring back the latest AI answer"),
    editorCallback: (editor: Editor) => {
      const view = (editor as unknown as { cm?: EditorView }).cm;
      if (view) plugin.tasks.bringBack(view);
    },
  });
  // Deep discussions kept on this device: search, then back to the place of one
  plugin.addCommand({
    id: "recent-discussions",
    name: T("最近的讨论", "Recent discussions"),
    callback: () => new RecentTalksModal(plugin.app, plugin.tasks).open(),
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
  // Finding, installing and signing in to the AI programs: computers only
  if (platform.cli) {
    plugin.addCommand({
      id: "ai-setup",
      name: T("AI 引导（检测、安装、登录）", "AI setup (check, install, sign in)"),
      callback: () => new AiSetupModal(plugin).open(),
    });
  }
  plugin.addCommand({
    id: "check-note",
    name: T("检查这篇笔记的格式", "Check this note's formatting"),
    editorCallback: (editor: Editor) => {
      const view = (editor as unknown as { cm?: EditorView }).cm;
      if (view) checkNext(view, true);
    },
  });
  plugin.addCommand({
    id: "habits",
    name: T("我的习惯", "My habits"),
    callback: () => new HabitsModal(plugin).open(),
  });
  plugin.addCommand({
    id: "practice",
    name: T("闯关练习（新手引导）", "Practice levels (getting started)"),
    callback: () => void plugin.openPractice(),
  });
  plugin.addCommand({
    id: "toggle",
    name: T("开关输入提示", "Toggle suggestions"),
    callback: async () => {
      plugin.settings.enabled = !plugin.settings.enabled;
      await plugin.saveNow();
      new Notice("TeX Lantern: " + (plugin.settings.enabled ? T("已开启", "on") : T("已关闭", "off")));
      plugin.paintLight();
    },
  });
  plugin.addCommand({
    id: "toggle-hints",
    name: T("开关说明文字", "Toggle explanations"),
    callback: async () => {
      plugin.settings.showHints = !plugin.settings.showHints;
      await plugin.saveNow();
      new Notice(T("说明文字：", "Explanations: ") + (plugin.settings.showHints ? T("显示", "shown") : T("隐藏", "hidden")));
    },
  });
}
