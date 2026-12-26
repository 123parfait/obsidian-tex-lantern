// TeX Lantern in Obsidian's right-click menu of the editor (design baseline 1.0, "用户已有的习惯"): with text selected,
// the same actions as the selection toolbar, so the keyboard (Shift+F10, the menu key) and the mouse both reach them.
// ✦ marks the ones that open the request box (nothing is sent before Enter there).
import type { EditorView } from "@codemirror/view";
import type { Editor, Menu } from "obsidian";
import { selActs } from "../editor/sel-bar";
import { togglePast } from "../editor/ready-panel";
import { T } from "../i18n";
import type { PluginContext } from "../plugin-context";
import { editorInfoField } from "obsidian";
import type { pastRows } from "../services/note-talks";

/** rows = services/note-talks.ts pastRows (handed in: this window layer does not reach into the services). */
export function registerEditorMenu(plugin: PluginContext, rows: typeof pastRows) {
  plugin.registerEvent(plugin.app.workspace.on("editor-menu", (menu: Menu, editor: Editor) => {
    const view = (editor as unknown as { cm?: EditorView }).cm;
    const acts = view ? selActs(view) : [];
    const talks = view ? rows(plugin.tasks, view.state, view.state.field(editorInfoField, false)?.file?.path ?? "").length : 0;
    if (!acts.length && !talks) return;
    menu.addSeparator();
    for (const a of acts) menu.addItem(item => item.setTitle(a.button.ai ? "✦ " + a.button.label : a.button.tag).setSection("tex-lantern").onClick(() => a.run()));
    // Every discussion of this note, in a list under it (stage 3): only when it has some
    if (view && talks) menu.addItem(item => item.setTitle(T("本篇的讨论", "This note's discussions")).setSection("tex-lantern").onClick(() => togglePast(view, true)));
  }));
}
