// The request box (editor/ask-box.ts) and the empty-line lantern (editor/lantern.ts) in the plugin: what they are
// given. Kept out of main.ts.
import { belowTable } from "../editor/after-table";
import { anchors } from "../editor/anchor-field";
import { pendingHost } from "../editor/review-host";
import { writeOnBelow } from "../editor/write-below";
import { clearOldReviews } from "../editor/review-keep";
import { traceMarks, unchecked } from "../editor/trace-mark";
import { traceHost } from "./traces";
import { pending } from "../editor/talk-pending";
import type { EditorState, Extension } from "@codemirror/state";
import { type App, Notice, editorInfoField } from "obsidian";
import { type PastHost, makePastPanel } from "../editor/past-panel";
import { type PastDeps, pastAct, pastRows, removeTalk } from "./note-talks";
import { roundCount } from "../discuss/round-count";
import { setRemover } from "../editor/talk-remove";
import { closeTab } from "../editor/talk-tab-reg";
import { RemoveModal } from "../ui/remove-modal";
import { askBox } from "../editor/ask-box";
import { lantern } from "../editor/lantern";
import { selBar } from "../editor/sel-bar";
import { platform } from "../platform";
import type { Suggestion } from "../core";
import type { AiMemory } from "../learning/ai-memory";
import type { CoachSettings } from "../settings/settings";
import { getProvider } from "../ai/providers";
import { T } from "../i18n";
import { SentModal, type SentView, aboutBare, refBare } from "../ui/sent-modal";
import type { AskRequest } from "../editor/ask-box";
import type { EditorView } from "@codemirror/view";
import { boxRefLabel, boxSend } from "./box-send";
import { type AskFirst, scopeChoices } from "../context/read-range";
import { boxSentText } from "./task-box";
import { withoutAi } from "./ai-wrote";
import { findHost as finder, namesNote, rangeFacts, whereFound } from "./find-host";
import { aiOffFor } from "../context/privacy";
import { type FoundPart, partName } from "../context/find-parts";
import type { RefScope } from "../context/scope";
import type { Attached } from "../context/attached";
import { notesHost } from "./attach-notes";
import { openTidy } from "../ui/tidy-modal";
import { exportTalks, historyOpened, storeWords } from "./talk-store";
import type { TaskService } from "./task-service";
import { useVaultStorage } from "../platform/vault-local";

export interface BoxPlugin {
  settings(): CoachSettings;
  tasks: TaskService;
  aiAskOn(): boolean;
  /** Opens the AI setup. */
  openAiSetup?(done?: () => void): void;
  memory(): AiMemory;
  shortcuts(): Record<string, string>;
  saveNow(): Promise<void>;
  aiWarm(): void;
  preview?(state: EditorState, items: Suggestion[]): void;
  app?: App;
}

const noteOf = (state: EditorState) => state.field(editorInfoField, false)?.file?.path ?? "";

export function makeAskBox(p: BoxPlugin): Extension {
  // 会读 layer 2: what AI says it lacks is looked for in the whole vault (never where AI is off)
  useVaultStorage(p.app ?? null); // drafts: kept for this vault only
  clearOldReviews();
  if (p.app) { const app = p.app; p.tasks.needs.finder = (note, words, asked) => finder(app, () => p.settings().aiOffPaths)(note, "", words, "vault", asked); p.tasks.needs.ask = readAsk(p); p.tasks.needs.facts = note => rangeFacts(app, note, p.settings().aiOffPaths); }
  if (p.app) offerRemove(p.app, p.tasks);
  // anchors (spec v0.9 T3) followed through edits and undo, for what is reviewed and written in (T4, T5)
  return [anchors(), belowTable(), writeOnBelow(), pending(pendingHost(() => p.tasks)), traceMarks(traceHost({ tasks: () => p.tasks, settings: () => p.settings(), noteOf })), askBox({
    trigger: () => p.settings().askTrigger,
    noteOf,
    allowedAt: () => p.settings().enabled,
    offersAt: state => p.settings().enabled && p.aiAskOn() && !aiOffFor(noteOf(state), p.settings().aiOffPaths),
    setup: () => (p.openAiSetup && !p.aiAskOn() ? back => p.openAiSetup?.(back) : undefined),
    send: (view, req) => boxSend({ ...p, settings: p.settings(), noteOf }, view, req),
    refLabel: (state, pos, scope, sel, found) => boxRefLabel({ settings: p.settings(), noteOf, aiAskOn: () => p.aiAskOn() }, state, pos, scope, sel, found),
    scopes: state => scopeChoices(p.app ? rangeFacts(p.app, noteOf(state), p.settings().aiOffPaths) : undefined, p.settings().readAsk),
    readAsk: readAsk(p),
    // 会读 (user 12-22): passages of other notes, looked for on this computer only; never where AI is off
    ...(p.app ? { find: (state: EditorState, text: string, scope: RefScope) => {
      const note = noteOf(state);
      if (!note || aiOffFor(note, p.settings().aiOffPaths) || !p.aiAskOn()) return Promise.resolve([]);
      return finder(p.app as App, () => p.settings().aiOffPaths)(note, withoutAi(state.doc.toString(), unchecked(state)), text, scope);
    }, names: (state: EditorState, text: string, scope: RefScope) => namesNote(p.app as App, noteOf(state), text, scope, p.settings().aiOffPaths),
    whereFound: (state: EditorState, part: FoundPart) => whereFound(noteOf(state), part) } : {}),
    ...(p.app ? { pickNote: (_state: EditorState, done: (part: FoundPart | string) => void) => notesHost(p.app as App, () => p.settings().aiOffPaths).pickNote(a => done(typeof a === "string" ? a : asPart(a))) } : {}),
    showSent: (view, req, back) => { if (p.app) new SentModal(p.app, sentView(p, view, req), back).open(); },
    // opening the box: the AI program gets ready while you write (starting it sends nothing)
    changed: (_v, open) => { if (open) p.aiWarm(); },
  }), lantern({
    on: () => !platform.touch && p.settings().enabled && p.settings().lanternEntry,
    can: () => p.settings().enabled,
    taught: () => p.settings().lanternTaught,
    teach: () => { p.settings().lanternTaught = true; void p.saveNow(); },
    trigger: () => p.settings().askTrigger,
    command: id => {
      const c = (p.app as unknown as { commands?: { executeCommandById(id: string): boolean } } | undefined)?.commands;
      return !!c && c.executeCommandById(id);
    },
  }), selBar({ on: () => !platform.touch && p.settings().enabled && p.settings().selectionBar, can: () => p.settings().enabled, tidy: (v, from, to) => { if (p.app) openTidy(p.app, v, from, to); } }),
  makePastPanel(pastHost(p.tasks, p.app))];
}

/** 「先问我」 / 「不用问」: kept in this vault's settings. */
const readAsk = (p: BoxPlugin): AskFirst => ({ on: () => p.settings().readAsk, set: ask => { p.settings().readAsk = ask; void p.saveNow(); } });

/** A note chosen with 📎, as a passage that goes along with the question. */
const asPart = (a: Attached): FoundPart => ({ key: "own:" + (a.path ?? a.name), path: a.path ?? a.name, name: a.name.replace(/\.(md|markdown|txt)$/i, ""), heading: "", text: a.text, snippet: a.text.replace(/\s+/g, " ").slice(0, 60), terms: [] });

/** 「查看发送内容」: the prompt a Tab would send now, or why nothing would be sent. */
export function sentView(p: Pick<BoxPlugin, "tasks" | "settings" | "aiAskOn">, view: EditorView, req: AskRequest): SentView {
  if (!req.text) return { why: T("框里还没有问题。写下要问的，再来看会发什么。", "Nothing in the box yet: write your question, then look again.") };
  const r = boxSentText(p.tasks.host, view.state, req.pos, req.text, req.deep, req.sel, { ref: req.ref, think: req.think, ...(req.found ? { found: req.found } : {}) });
  if (r === "AI_OFF") return { why: T("这篇笔记所在的地方关了 AI：什么都不会发出去。", "AI is off where this note is: nothing would be sent.") };
  if (r === "NO_AI") return { why: T("现在不能用 AI（还没设置、没同意或设置里关了）：什么都不会发出去。", "AI cannot be used right now (not set up, not agreed, or turned off): nothing would be sent.") };
  if (r === "PLACE") return { why: T("这里发不了：什么都不会发出去。", "Cannot be sent from here: nothing would be sent.") };
  const [, ref = "", ...about] = boxRefLabel({ settings: p.settings(), noteOf, aiAskOn: () => p.aiAskOn() }, view.state, req.pos, req.ref, req.sel, req.found?.length ?? 0).split("\n");
  const parts = (req.found ?? []).map(f => partName(f) + " · " + whereFound(noteOf(view.state), f) + T(` · ${f.text.length} 字`, ` · ${f.text.length} characters`));
  // selected text always goes (the request is about it): said on a row of its own, never "only your question"
  const sel = req.sel ? view.state.sliceDoc(req.sel.from, req.sel.to) : "", short = sel.replace(/\s+/g, " ").trim();
  const picked = sel ? T(`「${short.length > 24 ? short.slice(0, 24) + "…" : short}」 · ${sel.length} 字`, `“${short.length > 40 ? short.slice(0, 40) + "…" : short}” · ${sel.length} characters`) : undefined;
  return { prompt: r.prompt, ai: getProvider(p.settings().aiBackend)?.name ?? "AI", question: req.text, ref: refBare(ref), about: aboutBare(about.join(" · ")), ...(picked ? { selected: picked } : {}), ...(parts.length ? { parts } : {}) };
}

/** Deleting a discussion from any of its places: asked first, always in the same window. */
function offerRemove(app: App, tasks: TaskService) {
  setRemover((what, done) => {
    const h = tasks.history, key = what.key ?? (what.talk === undefined ? undefined : h.keyOf(what.talk)), talk = what.talk ?? (key === undefined ? undefined : h.talkOf(key));
    const rec = key === undefined ? undefined : h.store.get(key), rounds = (talk === undefined ? undefined : tasks.talks.get(talk)?.rounds) ?? rec?.rounds ?? [], live = talk === undefined ? undefined : tasks.desk.liveOf(talk);
    new RemoveModal(app, { request: rec?.title || rounds[0]?.request || live?.asking || live?.request || "", rounds: roundCount(rounds), busy: live?.state === "running" || live?.state === "queued", traces: key === undefined ? 0 : h.store.adoptsOf(key).length },
      withTraces => { if (talk !== undefined) closeTab(talk); removeTalk(tasks, { ...(talk === undefined ? {} : { talk }), ...(key === undefined ? {} : { key }) }, withTraces); }, done).open();
  });
}

/** 「这篇笔记的讨论」: the list and what its actions need (a note of its own is made next to the note). */
export function pastHost(tasks: TaskService, app?: App): PastHost {
  const deps: PastDeps = { noteOf: v => noteOf(v.state), say: text => new Notice(text),
    saveNote: async (name, text, from) => {
      if (!app) return null;
      const dir = from.includes("/") ? from.slice(0, from.lastIndexOf("/") + 1) : "";
      let path = `${dir}${name}.md`;
      for (let i = 2; app.vault.getAbstractFileByPath(path); i++) path = `${dir}${name} ${i}.md`;
      try { await app.vault.create(path, text); return path; } catch { return null; }
    } };
  return { rows: v => pastRows(tasks, v.state, noteOf(v.state)), act: (v, row, a) => pastAct(tasks, deps, v, row, a),
    ...(app ? { exportAll: () => void exportTalks(app, tasks.history) } : {}), where: () => storeWords(tasks.host.settings().talkFolder), opened: () => historyOpened(tasks) };
}
export { trialCard } from "../editor/trial-card";
