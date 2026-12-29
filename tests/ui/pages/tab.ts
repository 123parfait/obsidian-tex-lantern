// S7: a discussion in a tab of its own, beside a real editor, on the whole plugin with a fake AI answered by hand.
import "./poly";
(window as any).require = (id: string) => { throw new Error("no " + id + " in a page"); };
import { usePlatform } from "../../../src/platform";
import { windows } from "../../../src/platform/windows";
import { mobile } from "../../../src/platform/mobile";
const PHONE = /phone=1/.test(location.search), EN = /en=1/.test(location.search);
usePlatform(PHONE ? mobile : windows);
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { history } from "@codemirror/commands";
import { fakeObsidianApp, editorInfoField, MarkdownView, icons } from "obsidian";
import TexLantern from "../../../src/main";
import { TFile } from "obsidian";
import { lampsIn } from "../../../src/services/task-hosts";
import { setLang } from "../../../src/i18n";
import { talkUi } from "../../../src/editor/talk-ui";
import { openInTab } from "../../../src/editor/talk-tab-reg";
import { RecentTalksModal } from "../../../src/ui/recent-talks";
import { togglePast } from "../../../src/editor/ready-panel";
import katex from "katex";
// Formulas drawn as Obsidian would (harness only): $$…$$ blocks and $…$ inline, the rest as text
const esc = (t: string) => t.replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]!));
const tex = (t: string, display: boolean) => { try { return katex.renderToString(t, { displayMode: display, throwOnError: false }); } catch { return esc(t); } };
// ?rawmath: the Markdown renderer leaves formulas as text (as seen on a real phone while its math engine loads)
let rawMath = false;
(window as any).__rawMath = (on: boolean) => { rawMath = on; };
(window as any).__md = (md: string, el: HTMLElement) => {
  if (rawMath) { el.innerHTML = md.split(/\n{2,}/).map(par => `<p>${esc(par)}</p>`).join(""); return; }
  el.innerHTML = md.split(/\n{2,}/).map(par => { const m = par.trim().match(/^\$\$([\s\S]*)\$\$$/); return m ? `<div class="math-block">${tex(m[1], true)}</div>` : `<p>${par.split(/(\$[^$]+\$)/).map(x => (/^\$[^$]+\$$/.test(x) ? tex(x.slice(1, -1), false) : esc(x))).join("")}</p>`; }).join("");
};

(async () => {
  const leaves: any[] = [];
  let active: any = null, alc: ((l: any) => void) | null = null;
  const side = document.getElementById("side")!, heads = document.getElementById("heads")!, panes = document.getElementById("panes")!;
  const mdLeaf: any = { view: null };
  const drawHeads = () => {
    heads.empty();
    for (const l of leaves) {
      const h = heads.createDiv({ cls: "fake-tab" + (l === active ? " is-active" : "") });
      h.createSpan({ cls: "fake-icon" }).innerHTML = `<svg viewBox="0 0 100 100" width="16" height="16">${icons[l.view.getIcon()] ?? ""}</svg>`;
      h.createSpan({ text: l.view.getDisplayText() });
      h.createSpan({ cls: "fake-x", text: "×" }).addEventListener("click", () => l.detach());
      h.addEventListener("click", () => ws.revealLeaf(l));
    }
    side.style.display = leaves.length ? "" : "none";
    for (const l of leaves) l.view.containerEl.style.display = l === active ? "" : "none";
  };
  const makeLeaf = () => {
    const leaf: any = { view: null,
      async setViewState(v: any) { this.view = (window as any).__viewMakers[v.type](this); panes.appendChild(this.view.containerEl); leaves.push(this); active = this; await this.view.onOpen(); await this.view.setState(v.state ?? {}, {}); drawHeads(); },
      detach() { const i = leaves.indexOf(this); if (i < 0) return; leaves.splice(i, 1); this.view.stopAll(); void this.view.onClose(); this.view.containerEl.remove(); if (active === this) active = leaves[leaves.length - 1] ?? null; drawHeads(); },
      updateHeader() { drawHeads(); }, openFile: async () => {} };
    return leaf;
  };
  const ws: any = fakeObsidianApp.workspace;
  ws.on = (name: string, cb: any) => { if (name === "active-leaf-change") { const was = alc; alc = l => { was?.(l); cb(l); }; } // every listener is called, as in Obsidian
    return {}; };
  ws.getLeavesOfType = (t: string) => (t === "markdown" ? [mdLeaf] : leaves.filter(l => l.view?.getViewType() === t));
  ws.getLeaf = () => makeLeaf();
  ws.revealLeaf = async (l: any) => { if (leaves.includes(l)) { active = l; drawHeads(); } else if (l === mdLeaf) mdLeaf.view.containerEl.style.display = ""; };
  ws.setActiveLeaf = () => {}; ws.getMostRecentLeaf = () => mdLeaf;

  const p: any = new (TexLantern as any)(fakeObsidianApp, { id: "tex-lantern", dir: ".obsidian/plugins/tex-lantern", version: "0.5.3" });
  await p.onload();
  const s = p.settings;
  s.lanternTaught = true; s.aiConsent = true; s.aiReady = true; s.aiBackend = "claude"; s.aiBudget = "save"; s.language = EN ? "en" : "zh"; setLang(EN ? "en" : "zh");
  const sent: { prompt: string; ok: (t: string) => void; no: (e: Error) => void }[] = [];
  p.tasks.host.ask = (prompt: string) => new Promise<string>((ok, no) => sent.push({ prompt, ok, no }));
  p.tasks.host.mayAsk = () => true; p.tasks.host.aiOn = () => true;
  const file = { name: "高等数学笔记.md", path: "高等数学笔记.md", basename: "高等数学笔记", extension: "md" };
  const mk = (doc: string) => EditorState.create({ doc, selection: { anchor: doc.length }, extensions: [history(),
    editorInfoField.init(() => Object.assign(new (MarkdownView as any)(), { file })), EditorView.lineWrapping, ...(p.extensions[0] as any[])] });
  const view = new EditorView({ parent: document.getElementById("ed")!, state: mk("") });
  mdLeaf.view = Object.assign(new (MarkdownView as any)(), { file, editor: { cm: view }, containerEl: document.getElementById("ed")! });
  alc?.(mdLeaf);
  const rect = (el: Element | null | undefined) => { const r = el?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; };
  (window as any).lab = {
    ready: true,
    set: (d: string) => { view.setState(mk(d)); p.tasks.restore(view); view.focus(); },
    doc: () => view.state.doc.toString(),
    // A few notes in the vault (S8): what Obsidian would know of each, and their text
    vault: (notes: { path: string; text: string; tags?: string[]; links?: string[]; headings?: string[]; mtime?: number }[]) => {
      const tf = (n: { path: string; mtime?: number }) => Object.assign(new (TFile as any)(), { path: n.path, name: n.path.replace(/^.*\//, ""), basename: n.path.replace(/^.*\//, "").replace(/\.md$/, ""), extension: "md", stat: { mtime: n.mtime ?? 0 } });
      const fs = notes.map(n => ({ n, f: tf(n) })), v: any = fakeObsidianApp.vault, mc: any = fakeObsidianApp.metadataCache;
      v.getMarkdownFiles = () => fs.map(x => x.f); v.getFiles = v.getMarkdownFiles;
      v.getAbstractFileByPath = (path: string) => fs.find(x => x.f.path === path)?.f ?? null;
      v.cachedRead = async (f: any) => fs.find(x => x.f.path === f.path)?.n.text ?? "";
      mc.getFileCache = (f: any) => { const n = fs.find(x => x.f.path === f.path)?.n; return n ? { tags: (n.tags ?? []).map(tag => ({ tag })), headings: (n.headings ?? []).map(heading => ({ heading, level: 2 })) } : null; };
      mc.resolvedLinks = Object.fromEntries(notes.map(n => [n.path, Object.fromEntries((n.links ?? []).map(l => [l, 1]))]));
      return true;
    },
    /** You are in another note: this one is not on screen. */
    away: () => { mdLeaf.view.containerEl.style.display = "none"; return true; },
    bench: (n: number) => { const ts: number[] = []; view.focus(); for (let i = 0; i < n; i++) { const a = performance.now(), at = view.state.doc.length; view.dispatch({ changes: { from: at, insert: i % 12 === 11 ? "\n" : "字" }, selection: { anchor: at + 1 }, userEvent: "input.type" }); (view as any).measure?.(); ts.push(performance.now() - a); } const worstAt = ts.indexOf(Math.max(...ts)); ts.sort((x, y) => x - y); return { median: ts[n >> 1], p95: ts[Math.floor(n * 0.95)], worst: ts[n - 1], worstAt }; },
    setting: (k: string, v: unknown) => { p.settings[k] = v; return true; },
    rawMath: (on: boolean) => { (window as any).__rawMath(on); return true; },
    select: (a: number, b: number) => { view.dispatch({ selection: { anchor: a, head: b } }); view.focus(); return true; },
    cur: (n?: number) => { if (n !== undefined) view.dispatch({ selection: { anchor: n } }); view.focus(); return view.state.selection.main.head; },
    ask: (pos: number, q: string, deep = true) => { p.tasks.sendAt(view, pos, q, deep); return sent.length; },
    ok: (q: string, t: string) => sent.filter(x => x.prompt.includes(q)).at(-1)!.ok(t), no: (q: string) => sent.filter(x => x.prompt.includes(q)).at(-1)!.no(new Error("timeout")),
    sent: () => sent.map(x => x.prompt),
    talks: () => lampsIn(p.tasks, view.state).map(l => l.talk),
    lamps: () => lampsIn(p.tasks, view.state).map(l => ({ talk: l.talk, kind: l.kind, tab: !!l.tab })),
    dots: () => [...document.querySelectorAll<HTMLElement>(".cm-content .tl-lamp-at")].map(e => ({ say: e.querySelector(".tl-lamp")!.getAttribute("aria-label"), xy: rect(e) })),
    open: () => view.state.field(talkUi, false)?.open ?? [],
    boxes: () => document.querySelectorAll(".cm-content .tl-talk.is-open").length,
    toTab: (talk: number) => openInTab(talk),
    tabs: () => leaves.map(l => ({ title: l.view.getDisplayText(), talk: l.view.talk, key: l.view.key, active: l === active })),
    close: (i = -1) => leaves.at(i)?.detach(),
    cmd: (id: string) => { const c = p.commands.find((x: any) => x.id === id); c?.callback?.(); return !!c; },
    q: (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)].map(e => e.textContent),
    at: (sel: string, i = 0) => rect(document.querySelectorAll(sel)[i]),
    focusIn: () => { const a = document.activeElement as HTMLTextAreaElement | null; return { cls: a?.className ?? "", value: a?.value ?? "", sel: [a?.selectionStart, a?.selectionEnd], inTab: !!a?.closest?.("#side") }; },
    hist: () => p.tasks.history.store.list().map((k: any) => ({ key: k.key, note: k.note, req: k.rounds[0]?.request ?? k.source, lost: !!k.lost, place: !!k.place, rounds: k.rounds.length, title: k.title ?? "" })),
    flush: () => p.tasks.history.flush(),
    notices: () => (window as any).__notices ?? [],
    modal: () => { const m = (window as any).__modals?.at(-1); return m && document.body.contains(m.containerEl) ? { title: m.titleEl.textContent, pre: m.contentEl.querySelector("pre")?.textContent ?? null } : null; },
    closeModal: () => (window as any).__modals?.at(-1)?.close(),
    menu: () => [...document.querySelectorAll<HTMLElement>(".menu .menu-item")].map(e => e.textContent),
    pick: (text: string) => { const it = [...document.querySelectorAll<HTMLElement>(".menu .menu-item")].find(e => e.textContent?.includes(text)); it?.click(); return !!it; },
    live: (talk: number) => p.tasks.desk.liveOf(talk)?.state ?? "",
    rounds: (talk: number) => p.tasks.talks.get(talk)?.rounds.length ?? -1,
    drafts: () => [...p.tasks.follow.drafts.entries()],
    del: (from: number, to: number) => view.dispatch({ changes: { from, to }, userEvent: "delete" }),
    recent: () => new (RecentTalksModal as any)(fakeObsidianApp, p.tasks).getSuggestions("").map((k: any) => k.rounds[0].request),
    chooseRecent: (i = 0) => { const m: any = new (RecentTalksModal as any)(fakeObsidianApp, p.tasks); m.onChooseSuggestion(m.getSuggestions("")[i]); },
    panel: () => togglePast(view, true),
    toPanelTab: () => { const b = document.querySelector<HTMLElement>(".tl-panel-totab"); b?.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); return !!b; },
  };
})();
