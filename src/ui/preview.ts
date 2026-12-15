// Renders the preview box with Obsidian's own math and Markdown renderers.
import { Component, MarkdownRenderer, finishRenderMath, renderMath } from "obsidian";
import type { ShellCtx } from "../plugin-context";
import { T } from "../i18n";
import { previewable, previewMarkdown } from "../core";
import { setPreviewRenderer } from "../editor/widget";

export function installPreviewRenderer(plugin: Pick<ShellCtx, "app" | "register">) {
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
        el.addClass("markdown-rendered"); // Obsidian's own look for tables, lists and quotes
        if (p.rest) {
          // An answer in pieces: the piece that is taken next is lit, the rest follows dimmed
          void MarkdownRenderer.render(plugin.app, previewMarkdown(p.md), el.createDiv({ cls: "tl-piece-now" }), "", owner);
          void MarkdownRenderer.render(plugin.app, previewMarkdown(p.rest), el.createDiv({ cls: "tl-piece-rest" }), "", owner);
        } else void MarkdownRenderer.render(plugin.app, previewMarkdown(p.md), el, "", owner);
      }
    } catch { el.remove(); }
  });
}
