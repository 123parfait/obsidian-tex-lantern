// 灯痕 (stage 3 S2) on the whole plugin in a real editor: requests from the box with a fake AI answered by hand.
import "./poly";
(window as any).require = (id: string) => { throw new Error("no " + id + " in a page"); };
import { usePlatform } from "../../../src/platform";
import { windows } from "../../../src/platform/windows";
import { mobile } from "../../../src/platform/mobile";
const PHONE = /phone=1/.test(location.search);
usePlatform(PHONE ? mobile : windows);
import katex from "katex";
import { Platform } from "obsidian";
if (PHONE) {
  (Platform as any).isIosApp = true; // (its toolbar is the app's own only with body.has-native-chrome: touch.mjs)
  document.body.classList.add("is-mobile");
  // Previews with their real heights: to-dos and block formulas, as Obsidian draws them (the rest as text)
  (window as any).__md = (md: string, el: HTMLElement) => {
    const tex = md.match(/\$\$([\s\S]*?)\$\$/)?.[1];
    if (/^```mermaid/m.test(md)) { el.innerHTML = `<div class="mermaid"><svg width="260" height="150" viewBox="0 0 260 150"><g fill="none" stroke="currentColor"><rect x="60" y="6" width="140" height="44" rx="4"/><path d="M130 50v34M130 84l80 30-80 30-80-30z"/></g><g fill="currentColor" font-size="15" text-anchor="middle"><text x="130" y="34">写下一个任务</text><text x="130" y="119">完成了吗？</text></g></svg></div>`; return; }
    if (tex !== undefined) { el.innerHTML = katex.renderToString(tex, { displayMode: true, throwOnError: false }); return; }
    if (/^- \[ \]/m.test(md)) el.innerHTML = "<ul>" + md.split("\n").map(() => `<li><input type="checkbox"></li>`).join("") + "</ul>"; else el.textContent = md;
  };
}
import { EditorState } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { deleteCharBackward, history, historyKeymap } from "@codemirror/commands";
import { fakeObsidianApp, editorInfoField, MarkdownView, TFile } from "obsidian";
import TexLantern from "../../../src/main";
import { lampsIn, talkBlockHost } from "../../../src/services/task-hosts";
import { redrawLamps } from "../../../src/editor/lamps";
import { toggleTraces } from "../../../src/editor/trace-mark";
import { setLang } from "../../../src/i18n";
import { talkUi } from "../../../src/editor/talk-ui";
import { taskMarks as taskMarksField } from "../../../src/editor/task-marks";
import { togglePast } from "../../../src/editor/ready-panel";
import { CoachSettingTab } from "../../../src/settings/tab";
import { exportText } from "../../../src/discuss/history-format";
import { importTalks } from "../../../src/services/talk-store";
import { OldRequestsModal } from "../../../src/ui/old-requests-modal";
import { oldTools } from "../../../src/services/old-lines";
import { getProvider, registerProvider } from "../../../src/ai/providers";
const EN = /en=1/.test(location.search);
(async () => {
  const p: any = new (TexLantern as any)(fakeObsidianApp, { id: "tex-lantern", dir: ".obsidian/plugins/tex-lantern", version: "0.5.3" });
  await p.onload();
  const s = p.settings;
  s.lanternTaught = true; s.aiConsent = true; s.aiReady = true; s.aiBackend = "claude"; s.aiBudget = "save"; s.language = EN ? "en" : "zh"; setLang(EN ? "en" : "zh");
  const sent: { prompt: string; how: { effort?: string }; ok: (t: string) => void; no: (e: Error) => void }[] = [];
  p.tasks.host.ask = (prompt: string, how: { effort?: string }) => new Promise<string>((ok, no) => sent.push({ prompt, how, ok, no }));
  p.tasks.host.mayAsk = () => true; p.tasks.host.aiOn = () => true;
  const mk = (doc: string, name: string) => EditorState.create({ doc, selection: { anchor: doc.length }, extensions: [history(), keymap.of(historyKeymap), ...(PHONE ? [keymap.of([{ key: "Backspace", run: deleteCharBackward }])] : []),
    editorInfoField.init(() => Object.assign(new (MarkdownView as any)(), { app: fakeObsidianApp, file: { name, path: name, basename: name.replace(".md", ""), extension: "md" } })),
    EditorView.lineWrapping, ...(p.extensions[0] as any[])] });
  const view = new EditorView({ parent: document.getElementById("ed")!, state: mk("", "a.md") });
  const quotaAsked: string[] = [], quotaWaits: (() => void)[] = [];
  let copied = "";
  const opened: string[] = [];
  let saves = 0;
  document.addEventListener("copy", e => { copied = (e as ClipboardEvent).clipboardData?.getData("text/plain") ?? "(none)"; });
  const rect = (el: Element | null | undefined) => { const r = el?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; };
  (window as any).lab = {
    ready: true,
    set: (d: string) => { view.setState(mk(d, "a.md")); view.focus(); },
    traces: (on?: boolean) => toggleTraces(view, on),
    // typing speed (T7): n keystrokes at `at` (default the end), each one dispatched and measured with the layout it causes
    bench: (n: number, at0?: number) => { const ts: number[] = []; view.focus(); let at = at0 ?? view.state.doc.length; for (let i = 0; i < n; i++) { const a = performance.now(); view.dispatch({ changes: { from: at, insert: i % 12 === 11 ? "\n" : "字" }, selection: { anchor: at + 1 }, userEvent: "input.type" }); at++; (view as any).measure?.(); ts.push(performance.now() - a); } ts.sort((x, y) => x - y); return { median: ts[n >> 1], p95: ts[Math.floor(n * 0.95)], worst: ts[n - 1] }; },
    len: () => view.state.doc.length,
    // 会读 (12-22): a few notes in the vault, and what was opened from 「读了：…」
    vault: (notes: { path: string; text: string; headings?: string[] }[]) => {
      const tf = (n: { path: string }) => Object.assign(new (TFile as any)(), { path: n.path, name: n.path.replace(/^.*\//, ""), basename: n.path.replace(/^.*\//, "").replace(/\.md$/, ""), extension: "md", stat: { mtime: ++saves, size: 0 } });
      const fs = notes.map(n => ({ n, f: tf(n) })), v: any = fakeObsidianApp.vault, mc: any = fakeObsidianApp.metadataCache;
      v.getMarkdownFiles = () => fs.map(x => x.f); v.getFiles = v.getMarkdownFiles;
      v.cachedRead = async (f: any) => fs.find(x => x.f.path === f.path)?.n.text ?? "";
      v.getAbstractFileByPath = (path: string) => fs.find(x => x.f.path === path)?.f ?? null;
      mc.getFileCache = (f: any) => { const n = fs.find(x => x.f.path === f.path)?.n; return n ? { headings: (n.headings ?? []).map(heading => ({ heading, level: 1 })) } : null; };
      (fakeObsidianApp.workspace as any).openLinkText = async (l: string) => { opened.push(l); };
      // A note opened with words lit in it: which words
      (fakeObsidianApp.workspace as any).getLeaf = () => ({ view: { containerEl: document.createElement("div") }, openFile: async (f: any, o: any) => { const m = o?.eState?.match; opened.push(f.path + (m ? " → " + m.matches.map(([a, b]: number[]) => m.content.slice(a, b)).join(" | ") : "")); } });
      return true;
    },
    opened: () => opened,
    // what Obsidian says when a note was changed (services/source-host.ts watchNotes)
    changedNote: () => { p.tasks.sources.again(); return true; },
    // The settings file changed outside this window: file = its new text ("" and half a file do not parse, like the real one)
    outside: async (file: string, waiting = false) => {
      let written: string | null = null;
      p.loadData = async () => JSON.parse(file) as unknown; p.saveData = async (d: unknown) => { written = JSON.stringify(d); };
      if (waiting) p.saveSoon();
      await p.onExternalSettingsChange();
      const asked = p.saveTimer !== null; if (asked) await p.saveNow();
      return { off: s.aiOffPaths, fade: s.fadeAfter, asked, writtenOff: written ? (JSON.parse(written) as { aiOffPaths: string[] }).aiOffPaths : null };
    },
    saved: async () => { let t = ""; p.saveData = async (d: unknown) => { t = JSON.stringify(d); }; await p.saveNow(); return t; },
    setting: (k: string, v: unknown) => { s[k] = v; return true; },
    put: (q: string) => { const t = p.tasks.board.list().find(x => x.request.includes(q)); return t ? p.tasks.put(view, t.talk) : false; },
    note: (d: string, name: string) => { view.setState(mk(d, name)); p.tasks.restore(view); view.focus(); },
    rewrite: (from: number, to: number, q: string) => { p.tasks.sendAt(view, to, q, false, undefined, { from, to }); return sent.length; },
    doc: () => view.state.doc.toString(),
    cur: (n?: number) => { if (n !== undefined) view.dispatch({ selection: { anchor: n } }); view.focus(); return view.state.selection.main.head; },
    ask: (pos: number, q: string, deep: boolean) => { p.tasks.sendAt(view, pos, q, deep); return sent.length; },
    okLast: (t: string) => { sent[sent.length - 1].ok(t); },
    ok: (q: string, t: string) => sent.find(x => x.prompt.includes(q))!.ok(t), okLast: (t: string) => sent.at(-1)!.ok(t), no: (q: string) => sent.find(x => x.prompt.includes(q))!.no(new Error("timeout")),
    kinds: () => lampsIn(p.tasks, view.state).map(l => l.kind),
    dots: () => [...document.querySelectorAll<HTMLElement>(".cm-content .tl-lamp-at")].map(e => ({ kind: e.firstElementChild!.className, say: e.getAttribute("aria-label"), xy: rect(e) })),
    lines: () => [...document.querySelectorAll<HTMLElement>(".tl-point")].map(e => e.className + " | " + e.textContent),
    show: (v: string) => { s.lampShow = v; redrawLamps(p.tasks.places.views); },
    redraw: () => redrawLamps(p.tasks.places.views),
    read: (talk: number) => talkBlockHost(p.tasks).read(talk),
    talks: () => lampsIn(p.tasks, view.state).map(l => l.talk),
    open: () => view.state.field(talkUi, false)?.open.length ?? 0,
    copyAll: () => { view.focus(); view.dispatch({ selection: { anchor: 0, head: view.state.doc.length } }); document.execCommand("copy"); return new Promise(r => setTimeout(() => { view.dispatch({ selection: { anchor: view.state.doc.length } }); r(copied); }, 20)); },
    past: (on?: boolean) => togglePast(view, on),
    pastRows: () => [...document.querySelectorAll<HTMLElement>(".tl-past-row")].map(e => e.textContent),
    pastTabs: () => [...document.querySelectorAll<HTMLElement>(".tl-panel-tab")].map(e => (e.classList.contains("is-on") ? "*" : "") + e.textContent),
    pastAt: (sel: string, i = 0) => rect(document.querySelectorAll(sel)[i]),
    flush: () => p.tasks.history.flush(),
    take: (pos: number) => { view.dispatch({ selection: { anchor: pos } }); view.focus(); },
    del: (from: number, to: number) => view.dispatch({ changes: { from, to }, userEvent: "delete" }),
    focusIn: () => document.activeElement?.className ?? "",
    aiOn: () => { p.aiAskOn = () => true; p.aiService.askOn = () => true; },
    noAi: () => { p.aiAskOn = () => false; p.aiService.askOn = () => false; },
    sentAll: () => sent.map(x => x.prompt), hows: () => sent.map(x => x.how?.effort),
    modal: () => { const m = (window as any).__modals?.at(-1); return m && document.body.contains(m.containerEl) ? { title: m.titleEl.textContent, pre: m.contentEl.querySelector("pre")?.textContent ?? null, text: m.contentEl.textContent } : null; },
    closeModal: () => (window as any).__modals?.at(-1)?.close(),
    q: (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)].map(e => e.textContent),
    at: (sel: string, i = 0) => rect(document.querySelectorAll(sel)[i]),
    hist: () => p.tasks.history.store.list().map((k: any) => ({ key: k.key, req: k.rounds[0]?.request ?? k.source, lost: !!k.lost, place: !!k.place, rounds: k.rounds.length })),
    settings: (find: string) => {
      const tab: any = new (CoachSettingTab as any)(fakeObsidianApp, p); tab.advanced = true; tab.display();
      const box = document.body.createDiv({ cls: "tl-shot-settings" }); box.appendChild(tab.containerEl);
      document.getElementById("ed")!.style.display = "none";
      const row = [...box.querySelectorAll<HTMLElement>(".setting-item")].find(e => e.querySelector(".setting-item-name")?.textContent === find);
      row?.scrollIntoView({ block: "start" }); return !!row;
    },
    importDemo: () => {
      const h = p.tasks.history, list = h.store.list(), now = Date.now();
      const backup = exportText([
        ...list.slice(0, 2).map((t: any, i: number) => ({ ...t, rounds: [...t.rounds, { request: i ? "能再举个例子吗" : "换个说法", answer: "（另一台电脑上多聊的一轮）", taken: false }], usedAt: now - 3600e3 * (i + 1) })),
        ...list.slice(2), { ...list[0], key: "fresh-1", usedAt: now - 86400e3 }], now);
      return importTalks(fakeObsidianApp, h, backup);
    },
    oldDemo: (d: string, source: string, answer: string) => {
      const now = Date.now();
      p.tasks.history.store.put({ key: "old-1", mode: "deep", note: "a.md", paths: ["a.md"], source, rounds: [{ request: source.replace(/^;+/, ""), answer, taken: false }], seen: "", unread: true, startedAt: now - 9e7, usedAt: now - 9e7 });
      view.setState(mk(d, "a.md")); p.tasks.restore(view); view.focus();
      return view.state.field(taskMarksField, false)?.length ?? -1;
    },
    // a table cell is an editor of its own inside the note's table box
    cell: () => { const w = view.dom.createDiv({ cls: "cm-table-widget" }).createDiv({ cls: "table-cell-wrapper" }); const v = new EditorView({ parent: w, state: mk("", "a.md") }); v.focus(); return true; },
    tidy: () => new OldRequestsModal(fakeObsidianApp, view, ";;", oldTools(p.tasks)).open(),
    notices: () => (window as any).__notices ?? [],
    edCmd: (id: string) => { const c = p.commands.find((x: any) => x.id === id); return c?.editorCheckCallback?.(false, { cm: view }) ?? false; },
    // 「额度」: the AIs set up here (first = in use), what each will answer, and today's use; answers wait for quotaIn()
    quota: (ais: any[], answers: Record<string, any>, by: Record<string, any>, now: number) => {
      const real = Date.now, shift = now - real(); Date.now = () => real() + shift;
      const keys: Record<string, string> = Object.fromEntries(ais.filter(a => a.aiBaseUrl).map(a => [a.aiBaseUrl, "sk-test"]));
      p.apiKey = (b = s.aiBaseUrl) => keys[b] ?? ""; p.checkAiNow = async () => null;
      const full = (a: any) => ({ aiCommand: "", aiModel: "", aiModelDeep: null, aiBaseUrl: "", ready: true, ...a });
      s.aiKnown = ais.map(full); Object.assign(s, { aiCommand: "", aiModelDeep: null, aiModels: {} }, full(ais[0])); delete s.ready;
      s.aiUsage = { ...p.ai.usage.today(), by, requests: Object.values(by).reduce((n: number, x: any) => n + x.requests, 0) };
      for (const id of ["claude", "codex", "openai", "acp"]) registerProvider({ ...getProvider(id)!, quota: o => { quotaAsked.push(id + (o.command ? " " + o.command : "")); return new Promise((ok, no) => quotaWaits.push(() => { const a = answers[id === "openai" ? "openai|" + o.command : id === "acp" ? "acp|" + o.model : id]; if (typeof a === "string") no(new Error(a)); else ok(a); })); } });
      return true;
    },
    quotaIn: () => { quotaWaits.splice(0).forEach(f => f()); return quotaAsked; },
    inUse: () => ({ id: s.aiBackend, model: s.aiModel, deep: s.aiModelDeep, base: s.aiBaseUrl }),
    workspace: () => fakeObsidianApp.workspace, view: () => view,
    cmd: (id: string) => { const c = p.commands.find((x: any) => x.id === id); c?.callback?.(); return !!c; },
  };
})();
