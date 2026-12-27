// Commands in the command palette (keys can be changed under Settings → Hotkeys).
import { Editor, Notice, Platform, apiVersion } from "obsidian";
import { noteTrouble, troubles } from "./platform/trouble";
import { extrasLeft } from "./discuss/extra";
import { openQuota } from "./ui/quota-card";
import { diagnosticsText } from "./services/diagnostics";
import { EditorView } from "@codemirror/view";
import type { PluginContext } from "./plugin-context";
import { T } from "./i18n";
import { platform } from "./platform";
import { AiSetupModal } from "./ui/ai-setup";
import { HabitsModal } from "./ui/habits-modal";
import { checkNext } from "./editor/line-check";
import { openBoxFor } from "./editor/ask-box";
import { openLantern } from "./editor/lantern";
import { openSelBar } from "./editor/sel-bar";
import { openTidy, paragraphAt } from "./ui/tidy-modal";
import { registerEditorMenu } from "./ui/editor-menu";
import { registerTalkCommands } from "./commands-talks";
import { pastRows } from "./services/note-talks";

export function registerCommands(plugin: PluginContext) {
  registerEditorMenu(plugin, pastRows);
  registerTalkCommands(plugin);
  // The lantern key as a command too (its key can be set under Settings → Hotkeys): the toolbar for selected text,
  // otherwise the lantern menu at the cursor
  plugin.addCommand({
    id: "open-lantern",
    name: T("打开灯笼（选中时是工具栏）", "Open the lantern (the toolbar when text is selected)"),
    icon: "sparkles",
    editorCheckCallback: (checking: boolean, editor: Editor) => {
      const view = (editor as unknown as { cm?: EditorView }).cm;
      if (!view) return false;
      if (checking) return true;
      if (!openSelBar(view, true)) openLantern(view, true);
      return true;
    },
  });
  // ✦ on the toolbar above the keyboard (user 12-23): the request without typing ";;", about the selected text if any
  plugin.addCommand({
    id: "open-request",
    name: T("✦ 让 AI 写，或问 AI", "✦ Ask AI, or let it write"),
    icon: "sparkle",
    editorCheckCallback: (checking: boolean, editor: Editor) => {
      const view = (editor as unknown as { cm?: EditorView }).cm;
      if (!view || !plugin.settings.enabled) return false;
      if (checking) return true;
      const m = view.state.selection.main;
      return openBoxFor(view, m.to, m.empty, "", m.empty ? undefined : { from: m.from, to: m.to });
    },
  });
  // 整理格式 (user 12-22): the selected text, or the paragraph at the cursor; a preview first, local only
  plugin.addCommand({
    id: "tidy-format",
    name: T("整理格式（Markdown）", "Tidy the format (Markdown)"),
    editorCallback: (editor: Editor) => {
      const view = (editor as unknown as { cm?: EditorView }).cm;
      if (!view) return;
      const m = view.state.selection.main, r = m.empty ? paragraphAt(view, m.head) : m;
      openTidy(plugin.app, view, r.from, r.to);
    },
  });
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
  registerOtherCommands(plugin);
}

/** AI setup, checking a note, habits, practice, switches, diagnostics. */
function registerOtherCommands(plugin: PluginContext) {
  // Finding, installing and signing in to the AI programs: computers only
  if (platform.cli) {
    plugin.addCommand({
      id: "ai-setup",
      name: T("AI 引导（检测、安装、登录）", "AI setup (check, install, sign in)"),
      callback: () => new AiSetupModal(plugin).open(),
    });
  }
  // What is left at the AIs set up here: also in the light's menu, which phones do not have
  plugin.addCommand({
    id: "quota",
    name: T("额度：AI 还剩多少", "Quota: what is left at your AI"),
    callback: () => { openQuota(plugin, activeDocument.querySelector<HTMLElement>(".tl-light")); },
  });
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
    id: "one-minute-try",
    name: T("一分钟试写", "One-minute try"),
    callback: () => void plugin.openTrial(),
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
      await plugin.switchOn(!plugin.settings.enabled);
      new Notice("TeX Lantern: " + (plugin.settings.enabled ? T("已开启", "on") : T("已关闭", "off")));
    },
  });
  // 「复制诊断信息」 (code review 12-22): versions and recent problems by code, never anything of your notes
  plugin.addCommand({
    id: "copy-diagnostics",
    name: T("复制诊断信息（不含笔记内容）", "Copy diagnostic info (nothing of your notes)"),
    callback: async () => {
      const s = plugin.settings, text = diagnosticsText({ version: plugin.manifest.version, obsidian: apiVersion, os: platform.id, mobile: Platform.isMobile,
        ai: s.aiBackend, aiReady: s.aiReady, language: s.language, talks: plugin.tasks.history.store.size, extrasLeft: extrasLeft(), troubles: troubles() });
      try { await navigator.clipboard.writeText(text); new Notice(T("诊断信息已复制。里面没有笔记内容，可以直接贴到问题反馈里。", "Diagnostic info copied. It holds nothing of your notes; paste it into an issue.")); }
      catch (e) { noteTrouble("clipboard", e); new Notice(T("复制没有成功：", "Could not copy: ") + text, 15000); }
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
