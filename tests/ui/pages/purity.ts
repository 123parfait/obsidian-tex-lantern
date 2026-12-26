// The body-purity checks of design baseline 1.0 (page 21) on the whole plugin in a real editor.
import "./poly";
(window as any).require = (id: string) => { throw new Error("no " + id + " in a page"); };
import { usePlatform } from "../../../src/platform";
import { windows } from "../../../src/platform/windows";
usePlatform(windows);
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { history, undo } from "@codemirror/commands";
import { fakeObsidianApp, editorInfoField, MarkdownView } from "obsidian";
import TexLantern from "../../../src/main";
const docs = new Set<string>();
(async () => {
  const p: any = new (TexLantern as any)(fakeObsidianApp, { id: "tex-lantern", dir: ".obsidian/plugins/tex-lantern", version: "0.5.3" });
  await p.onload();
  p.settings.lanternTaught = false;
  const mk = (doc: string, name: string) => EditorState.create({ doc, selection: { anchor: doc.length }, extensions: [history(),
    editorInfoField.init(() => Object.assign(new (MarkdownView as any)(), { file: { name, path: name, basename: name.replace(".md", ""), extension: "md" } })),
    EditorView.lineWrapping, EditorView.updateListener.of(u => { if (u.docChanged) docs.add(u.state.doc.toString()); }), ...(p.extensions[0] as any[])] });
  const view = new EditorView({ parent: document.getElementById("ed")!, state: mk("# 笔记\n\n第一段正文。\n\n", "a.md") });
  view.focus();
  let copied = "";
  document.addEventListener("copy", e => { copied = (e as ClipboardEvent).clipboardData?.getData("text/plain") ?? "(none)"; });
  (window as any).lab = {
    ready: true,
    doc: () => view.state.doc.toString(),
    docs: () => [...docs],
    set: (d: string, name = "a.md") => { view.setState(mk(d, name)); view.focus(); },
    cur: (n?: number) => { if (n !== undefined) view.dispatch({ selection: { anchor: n } }); view.focus(); return view.state.selection.main.head; },
    copyAll: () => { view.focus(); view.dispatch({ selection: { anchor: 0, head: view.state.doc.length } }); document.execCommand("copy"); return new Promise(r => setTimeout(() => { view.dispatch({ selection: { anchor: view.state.doc.length } }); r(copied); }, 20)); },
    ghost: () => [...document.querySelectorAll<HTMLElement>(".cm-content [class*='tl-']")].map(e => e.className + ":" + (e.textContent ?? "").slice(0, 20)),
    shown: () => [...document.querySelectorAll<HTMLElement>("[class^='tl-'], [class*=' tl-']")].filter(e => e.offsetWidth || e.offsetHeight).map(e => e.className.split(" ").find(c => c.startsWith("tl-"))),
    undoAll: () => { let n = 0; while (undo(view) && n < 200) n++; return n; },
    focusNote: () => view.focus(),
  };
})();
