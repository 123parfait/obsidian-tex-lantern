// Renders the preview box with Obsidian's own math and Markdown renderers.
import { Component, MarkdownRenderer, finishRenderMath, loadMathJax, renderMath } from "obsidian";
import type { ShellCtx } from "../plugin-context";
import { T } from "../i18n";
import { previewable, previewMarkdown } from "../core";
import { cleanSvg, drawSvg } from "../editor/svg-clean";
import { hasSvg, splitSvg } from "../core/drawing";
import { renderPreviewInto, setPreviewRenderer } from "../editor/widget";

const HAS_MATH = /\$[^$\n]+\$|\$\$/;

/**
 * Formulas the Markdown renderer left as plain "$…$" text are drawn with the math renderer itself. On a phone the
 * math engine can still be loading when an answer is drawn (seen in a discussion tab on a real phone, 12-20).
 */
function mathLeft(el: HTMLElement): boolean {
  let drew = false;
  for (const p of Array.from(el.querySelectorAll<HTMLElement>("p"))) {
    const m = (p.textContent ?? "").trim().match(/^\$\$([\s\S]+)\$\$$/);
    if (m && !p.querySelector(".math, mjx-container")) { p.replaceWith(renderMath(m[1].trim(), true)); drew = true; }
  }
  const d0 = el.ownerDocument, walk = d0.createTreeWalker(el, NodeFilter.SHOW_TEXT), texts: Text[] = [];
  for (let n = walk.nextNode(); n; n = walk.nextNode()) if (/\$[^$\n]+\$/.test(n.nodeValue ?? "") && !n.parentElement?.closest(".math, mjx-container, code, pre")) texts.push(n as Text);
  for (const t of texts) {
    const parts = (t.nodeValue ?? "").split(/(\$\$[^$]+\$\$|\$[^$\n]+\$)/), frag = createFragment();
    for (const part of parts) {
      const d = part.match(/^\$\$([^$]+)\$\$$/), i = part.match(/^\$([^$\n]+)\$$/);
      frag.append(d ? renderMath(d[1].trim(), true) : i ? renderMath(i[1], false) : d0.createTextNode(part));
    }
    t.replaceWith(frag);
    drew = true;
  }
  return drew;
}

export function installPreviewRenderer(plugin: Pick<ShellCtx, "app" | "register">) {
  // Each rendered piece keeps its own owner while it is on screen (one shared owner, replaced with each new piece,
  // stopped the pieces before it while they were still being drawn: several answers are on screen in a tab)
  const owners = new Map<HTMLElement, Component>();
  const sweep = () => { for (const [el, o] of owners) if (!el.isConnected) { o.unload(); owners.delete(el); } };
  plugin.register(() => { for (const o of owners.values()) o.unload(); owners.clear(); });
  // The math engine: asked for once, so formulas are ready by the time an answer comes
  let mathReady = false;
  const math = loadMathJax().then(() => { mathReady = true; }, () => { mathReady = true; });
  setPreviewRenderer((el, p) => {
    try {
      if (!previewable(p.tex ?? p.md ?? "")) { el.remove(); return undefined; }
      if (p.tex) {
        el.appendChild(renderMath(p.tex, !!p.display));
        void finishRenderMath();
        if (el.querySelector("mjx-merror, .mjx-merror")) {
          el.addClass("tl-preview-error");
          el.createDiv({ cls: "tl-preview-note", text: T("这样写显示不出来，检查一下括号和拼写", "This won't display yet — check brackets and spelling") });
        }
      }
      else if (p.md && hasSvg(p.md)) {
        for (const part of splitSvg(p.md)) {
          const box = el.createDiv(), svg = part.svg === undefined ? null : cleanSvg(part.svg);
          if (svg) drawSvg(box, svg); else if (part.md) void renderPreviewInto(box, { md: part.md }); else box.setText(T("（这张图画不出来）", "(This drawing cannot be drawn)"));
        }
      }
      else if (p.md) {
        sweep();
        const owner = new Component(), md = previewMarkdown(p.md);
        owner.load();
        owners.set(el, owner);
        el.addClass("markdown-rendered"); // Obsidian's own look for tables, lists and quotes
        const draw = () => MarkdownRenderer.render(plugin.app, md, el, "", owner).then(() => { if (HAS_MATH.test(md) && mathLeft(el)) void finishRenderMath(); }, () => undefined);
        if (mathReady || !HAS_MATH.test(md)) return draw();
        el.setText(md);
        return math.then(() => { if (!el.isConnected && !el.parentElement) return undefined; el.empty(); return draw(); });
      }
    } catch { el.remove(); }
    return undefined;
  });
}
