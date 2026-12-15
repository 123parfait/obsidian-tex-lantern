// Commands in the command palette (keys can be changed under Settings → Hotkeys).
import { Editor, Notice } from "obsidian";
import { EditorView } from "@codemirror/view";
import type { PluginContext } from "./plugin-context";
import { T } from "./i18n";
import { platform } from "./platform";
import { AiSetupModal } from "./ui/ai-setup";
import { HabitsModal } from "./ui/habits-modal";
import { checkNext } from "./editor/line-check";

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
