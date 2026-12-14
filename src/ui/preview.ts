// Renders the preview box with Obsidian's own math and Markdown renderers.
import { Component, MarkdownRenderer, finishRenderMath, renderMath } from "obsidian";
import type { PluginContext } from "../plugin-context";
import { T } from "../i18n";
import { previewable } from "../core";
import { setPreviewRenderer } from "../editor/widget";

export function installPreviewRenderer(plugin: PluginContext) {
  // Rendered Markdown needs an owner that is cleaned up: one short-lived owner, replaced with each new preview
  let owner: Component | null = null;
  plugin.register(() => owner?.unload());
  setPreviewRenderer((el, p) => {
    try {
      if (!previewable(p.tex ?? p.md ?? "")) { el.remove(); return; }
      if (p.tex) {
        el.appendChild(renderMath(p.tex, !!p.display));
        void finishRenderMath();
        if (el.querySelector("mjx-merror, .mjx-merror")) {
          el.addClass("tl-preview-error");
          el.createDiv({ cls: "tl-preview-note", text: T("这样写显示不出来，检查一下括号和拼写", "This won't display yet — check brackets and spelling") });
        }
      }
      else if (p.md) {
        owner?.unload();
        owner = new Component();
        owner.load();
        void MarkdownRenderer.render(plugin.app, p.md, el, "", owner);
      }
    } catch { el.remove(); }
  });
}
