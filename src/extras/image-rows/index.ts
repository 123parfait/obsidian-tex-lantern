// Pictures side by side (an extra: nothing else in TeX Lantern uses this folder). Switched off in the settings, none
// of it is in the editor or the reading view, and rows show the way Obsidian shows them.
import type { Extension } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { type App, type Editor, MarkdownView, Menu, Modal, Platform, type Plugin, TFile, editorInfoField, editorLivePreviewField, getLinkpath } from "obsidian";
import { T } from "../../i18n";
import type { RowHost, RowSpot } from "./host";
import { MAX_IN_ROW, type Goal, picLineAbove, picsOf, rowText, withWidth } from "./rows";
import { evenOut } from "./seam";
import { dragPictures, imgsByLink } from "./drag";
import { glidePictures } from "./glide";
import { lineOf, redraw, rowField } from "./widget";
import { readingRows } from "./reading";
import { move, write } from "./write";

type Host = Pick<Plugin, "app" | "addCommand" | "registerEditorExtension" | "registerEvent" | "registerMarkdownPostProcessor"> & { settings: { imageRows: boolean } };

const slot: Extension[] = [];
let parts: Extension[] = [];

export function registerImageRows(plugin: Host) {
  const { app } = plugin, on = () => plugin.settings.imageRows;
  parts = [rowField(hostFor(app)), glidePictures, ...(Platform.isMobile ? [] : [dragPictures])];
  slot.length = 0;
  if (on()) slot.push(...parts);
  plugin.registerEditorExtension(slot);
  plugin.registerMarkdownPostProcessor(el => { if (on()) readingRows(el); });
  // A picture that was not there yet (still syncing) has come: draw the rows that miss one
  plugin.registerEvent(app.vault.on("create", () => { if (on()) app.workspace.iterateAllLeaves(l => {
    const view = l.view instanceof MarkdownView ? (l.view.editor as unknown as { cm?: EditorView }).cm : undefined;
    if (view?.dom.querySelector(".tl-ir-missing")) view.dispatch({ effects: redraw.of(null) });
  }); }));

  const command = (id: string, name: string, find: (view: EditorView) => (() => void) | null) => plugin.addCommand({ id, name, editorCheckCallback: (checking: boolean, editor: Editor) => {
    const view = (editor as unknown as { cm?: EditorView }).cm;
    const run = on() && view && !view.state.readOnly ? find(view) : null;
    if (run && !checking) run();
    return !!run;
  } });
  command("picture-beside-previous", T("和上一张图并排", "Put this picture beside the one above"), view => {
    const doc = view.state.doc, line = picLineAbove(doc, doc.lineAt(view.state.selection.main.head).number);
    const above = line > 1 ? picLineAbove(doc, line - 1) : 0;
    if (!above) return null;
    const goal: Goal = { line: above, index: picsOf(doc.line(above).text)!.length };
    return goal.index < MAX_IN_ROW ? () => void move(view, { line, index: 0 }, goal, imgsByLink(view)) : null;
  });
  command("pictures-one-per-line", T("把并排的图拆成一行一张", "Put the pictures of this row on lines of their own"), view => {
    const doc = view.state.doc, n = picLineAbove(doc, doc.lineAt(view.state.selection.main.head).number);
    return n && picsOf(doc.line(n).text)!.length > 1 ? () => split(view, n) : null;
  });
}

/** The switch in the settings was changed: open notes follow at once. */
export function imageRowsChanged(app: App, on: boolean) {
  slot.length = 0;
  if (on) slot.push(...parts);
  app.workspace.updateOptions();
  app.workspace.iterateAllLeaves(l => { if (l.view instanceof MarkdownView) l.view.previewMode?.rerender(true); });
}

/** The pictures of line n, one per line. */
function split(view: EditorView, n: number) {
  const line = view.state.doc.line(n);
  write(view, [{ from: line.from, to: line.to, insert: picsOf(line.text)!.map(p => withWidth(p.raw, null)).join("\n\n") }], "tl.picture-row");
}

function hostFor(app: App): RowHost {
  const fileOf = (link: string, source: string) => app.metadataCache.getFirstLinkpathDest(getLinkpath(link), source);
  return {
    drags: !Platform.isMobile,
    pathOf: s => s.field(editorInfoField, false)?.file?.path ?? "",
    address(link, source) {
      if (/^https?:\/\//i.test(link)) return link;
      const f = fileOf(link, source);
      return f instanceof TFile ? app.vault.getResourcePath(f) : null;
    },
    enlarge(src) {
      const m = new Modal(app);
      m.modalEl.addClass("tl-ir-large");
      m.contentEl.createEl("img", { attr: { src } }).addEventListener("click", () => m.close());
      m.open();
    },
    menu(e, spot) {
      const menu = new Menu(), { view, root, index } = spot;
      const add = (title: string, icon: string, run: () => void) => menu.addItem(i => i.setTitle(title).setIcon(icon).setSection("tex-lantern").onClick(run));
      const go = (goal: (line: number) => Goal) => { const line = lineOf(view, root); if (line) move(view, { line, index }, goal(line), imgsByLink(view)); };
      if (spot.src !== null) add(T("放大看", "Enlarge"), "maximize-2", () => this.enlarge(spot.src!));
      if (view.state.field(editorLivePreviewField, false) && !view.state.readOnly) {
        add(T("这张单独一行", "On a line of its own"), "rows-2", () => go(line => ({ line, side: "below" })));
        add(T("这一行恢复等高", "Equal heights for this row"), "align-vertical-justify-center", () => evenOut(view, root));
        add(T("从笔记里去掉（不删文件）", "Take it out of the note (the file stays)"), "x", () => takeOut(spot));
      }
      // Obsidian's own entries for this file (rename, copy, delete…)
      const f = fileOf(spot.pic.link, spot.source);
      if (f instanceof TFile) { menu.addSeparator(); app.workspace.trigger("file-menu", menu, f, "link-context-menu"); }
      menu.showAtMouseEvent(e);
    },
  };
}

function takeOut({ view, root, index }: RowSpot) {
  const n = lineOf(view, root), line = n ? view.state.doc.line(n) : null, pics = line && picsOf(line.text);
  if (!line || !pics || !pics[index]) return;
  const rest = pics.filter((_, i) => i !== index);
  write(view, [{ from: line.from, to: line.to, insert: rowText(rest.map(p => p.raw), null) }], "tl.picture-row");
}
