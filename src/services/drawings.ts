// The drawings of an answer (0.5.5 灯笺): looked at before the answer is offered (one that cannot be drawn never is), and
// kept as picture files when you take them.
import { type App, Notice, TFile, loadMermaid } from "obsidian";
import { drawingName, eachDrawing, fenceSvg, hasSvg, onlyDrawing, versionName } from "../core/drawing";
import { cleanSvg } from "../editor/svg-clean";
import type { LabelHost } from "../editor/svg-label";
import { T } from "../i18n";
import { freePath, makeFolder, pictureFolder } from "./own-folder";

/** The answer's drawing cannot be drawn. */
export const NO_DRAWING = "DRAWING";

export interface DrawingHost {
  /** The answer with its drawings made safe; throws NO_DRAWING. whole = the answer is of no use without them. */
  check(answer: string, whole: boolean): Promise<string>;
  /** The drawings of `text` as picture files, and the text that shows them; null = could not be written (said). */
  save(text: string, note: string, request: string): Promise<string | null>;
}

interface Drawer { parse?: (code: string) => unknown }
/** Can Obsidian draw this Mermaid code? Where its drawer cannot be asked, yes: then only the note shows it. */
export async function mermaidDraws(code: string, load: () => Promise<unknown> = loadMermaid): Promise<boolean> {
  let d: Drawer | undefined;
  try {
    const m = await load() as Drawer | undefined;
    d = (window as unknown as { pele?: Drawer }).pele ?? m;
    if (!d?.parse) return true;
    await d.parse("flowchart LR\n  a --> b");
  } catch { return true; }
  try { await d.parse(code); return true; } catch { return false; }
}

export async function checkDrawings(answer: string, whole: boolean, draws: (code: string) => Promise<boolean> = mermaidDraws): Promise<string> {
  const text = fenceSvg(answer), all = whole || !!onlyDrawing(text);
  return eachDrawing(text, ["svg", "mermaid"], async (code, kind, block) => {
    const clean = kind === "svg" ? cleanSvg(code) : null;
    if (clean) return "```svg\n" + clean.replace(/\n\s*\n/g, "\n") + "\n```";
    if (kind === "mermaid" && await draws(code)) return block;
    if (all) throw new Error(NO_DRAWING);
    return T("*（这里有一张图画不出来，已经去掉。可以再问一次。）*", "*(A drawing here could not be drawn and was left out. You can ask for it again.)*");
  });
}

export function drawingHost(app: () => App): DrawingHost {
  return {
    check: (answer, whole) => checkDrawings(answer, whole),
    async save(text, note, request) {
      if (!hasSvg(text)) return text;
      try {
        const a = app();
        return await eachDrawing(text, ["svg"], async code => {
          const clean = cleanSvg(code);
          if (!clean) throw new Error(NO_DRAWING);
          const name = drawingName(code, request, note, /[\u3400-\u9fff]/.test(request) ? "示意图" : /[a-z]{3}/i.test(request) ? "drawing" : T("示意图", "drawing")), folder = await pictureFolder(a, name, note);
          await makeFolder(a, folder || "/");
          const path = await freePath(a, folder, name, "svg");
          const file = await a.vault.create(path, clean);
          const link = a.fileManager.generateMarkdownLink(file, note);
          return link.startsWith("!") ? link : "!" + link;
        });
      } catch {
        new Notice(T("示意图没能存成图片，笔记没有动。再试一次。", "The drawing could not be saved as a picture. Your note is as it was: try again."), 6000);
        return null;
      }
    },
  };
}

/** The picture file behind a drawing in the note, for changing its words (editor/svg-label.ts). */
export const labelHost = (app: App, noteOf: LabelHost["noteOf"]): LabelHost => {
  const file = (link: string, note: string) => { const f = app.metadataCache.getFirstLinkpathDest(link.replace(/[#|].*$/, ""), note); return f instanceof TFile && f.extension === "svg" ? f : null; };
  return {
    noteOf,
    read: async (link, note) => { const f = file(link, note); return f ? app.vault.cachedRead(f) : null; },
    async next(link, note, svg) {
      const old = file(link, note);
      try {
        if (!old) return null;
        const path = await freePath(app, old.parent?.path ?? "", versionName(old.path), "svg", true), f = await app.vault.create(path, svg);
        const md = /\]\((.+)\)$/.exec(app.fileManager.generateMarkdownLink(f, note))?.[1];
        return { wiki: app.metadataCache.fileToLinktext(f, note, false), md: md ?? encodeURI(path) };
      } catch { new Notice(T("新图没能存下来，笔记没有动。再试一次。", "The new drawing could not be saved. Your note is as it was: try again."), 6000); return null; }
    },
  };
};
