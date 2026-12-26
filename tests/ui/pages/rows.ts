import "./poly";
import { EditorState, StateField } from "@codemirror/state";
import { Decoration, EditorView, WidgetType, keymap } from "@codemirror/view";
import { history, historyKeymap, defaultKeymap } from "@codemirror/commands";
import { editorLivePreviewField, editorInfoField, TFile } from "obsidian";
import { registerImageRows, imageRowsChanged } from "../../../src/extras/image-rows";
import { picsOf } from "../../../src/extras/image-rows/rows";
import { readingRows } from "../../../src/extras/image-rows/reading";
class Native extends WidgetType { constructor(readonly link: string, readonly w: number | null) { super(); } eq(o: Native) { return o.link === this.link && o.w === this.w; }
  toDOM() { const d = document.createElement("div"); d.className = "internal-embed media-embed image-embed is-loaded"; d.contentEditable = "false"; const w = d.appendChild(document.createElement("div")); w.className = "image-wrapper"; const i = w.appendChild(document.createElement("img")); i.src = this.link; if (this.w) i.width = this.w;
    d.addEventListener("dragstart", e => { e.dataTransfer!.setData("text/plain", "obsidian://open?file=" + this.link); (window as any).__native = "dragging"; });
    d.addEventListener("dragend", () => { (window as any).__native = "ended"; }); return d; } }
const mk = (s: EditorState) => { const r: any[] = []; for (let n = 1; n <= s.doc.lines; n++) { const l = s.doc.line(n), p = picsOf(l.text); if (p?.length === 1) { const c = s.selection.main.head; r.push(c >= l.from && c <= l.to ? Decoration.widget({ widget: new Native(p[0].link, p[0].width), block: true, side: 1 }).range(l.to) : Decoration.replace({ widget: new Native(p[0].link, p[0].width), block: true }).range(l.from, l.to)); } } return Decoration.set(r); };
const nativeField = StateField.define({ create: mk, update: (v, tr) => (tr.docChanged || tr.selection ? mk(tr.state) : v), provide: f => EditorView.decorations.from(f) });
const cmds: any = {}; let slot: any[] = []; let view: EditorView; const settings = { imageRows: true }; let post: any;
const app: any = { vault: { on: () => ({}), getResourcePath: (f: any) => f.path }, metadataCache: { getFirstLinkpathDest: (l: string) => { if (l.includes("missing")) return null; const f: any = new (TFile as any)(); f.path = l; return f; } }, workspace: { trigger: () => {}, iterateAllLeaves: () => {}, updateOptions: () => make(view.state.doc.toString()) } };
registerImageRows({ app, settings, addCommand: (c: any) => { cmds[c.id] = c; return c; }, registerEditorExtension: (e: any) => { slot = e; }, registerEvent: () => {}, registerMarkdownPostProcessor: (p: any) => { post = p; return p; } } as any);
function make(doc: string) { view?.destroy(); view = new EditorView({ parent: document.getElementById("ed")!, state: EditorState.create({ doc, selection: { anchor: doc.length }, extensions: [editorLivePreviewField.init(() => true), editorInfoField, history(), keymap.of([...historyKeymap, ...defaultKeymap]), EditorView.lineWrapping, nativeField, slot] }) }); (window as any).lab.view = view; }
(window as any).lab = { make, settings, toggle(on: boolean) { settings.imageRows = on; imageRowsChanged(app, on); }, text: () => view.state.doc.toString(), run: (id: string) => { const ed = { cm: view }; const ok = cmds[id].editorCheckCallback(true, ed); if (ok) cmds[id].editorCheckCallback(false, ed); return ok; }, cur: (n: number) => view.dispatch({ selection: { anchor: n } }), head: () => view.state.selection.main.head,
  read(html: string) { const r = document.getElementById("read")!; r.innerHTML = html; post(r); void readingRows; } };
