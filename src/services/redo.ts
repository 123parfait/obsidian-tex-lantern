// 「按新内容重算」 (user 12-26): a question of a discussion asked once more, on the notes as they stand now, because a
// sentence its answer rested on was changed. Only when you press it: it costs what any request costs. The old answer
// stays as the version before. What came back before and rested on the old text is not sent as if it still held
// (task-prompt.ts), and the passages of other notes are read afresh.
import type { EditorState } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import type { Attached } from "../context/attached";
import { ATTACH_CHARS } from "../context/attached";
import { type FoundPart, PART_CHARS, cutPart, foundBlock, questionTerms, sectionsOf } from "../context/find-parts";
import { aiOffFor } from "../context/privacy";
import { buildNew } from "../context/request";
import { REF_SCOPES, refText } from "../context/scope";
import { noteName, sentFound, sentHere } from "../context/sent";
import { partWords, whereOf } from "../context/where";
import type { Round } from "../discuss/talks";
import { isDoc } from "../papers/link";
import { docTexts } from "./doc-parts";
import { type TaskMark, taskMarks } from "../editor/task-marks";
import type { Task } from "../tasks/types";
import type { Followed } from "./follow-types";
import type { TaskService } from "./task-service";

/** What went along from other notes, as those stand now: [the passage, whether it is a whole note]. */
async function othersNow(t: TaskService, r: Round, live: Task | undefined, here: string): Promise<FoundPart[]> {
  const off = t.host.settings().aiOffPaths, out: FoundPart[] = [], was = new Map<string, { path: string; heading: string; text: string }>();
  const add = (path: string, heading = "", text = "") => { if (path && path !== here && !aiOffFor(path, off) && !was.has(path + "#" + heading)) was.set(path + "#" + heading, { path, heading, text }); };
  for (const s of live?.sent ?? []) if (!s.here && !s.known && s.kind === "note") add(s.path, s.heading, s.text);
  for (const p of r.read ?? []) if (p.bits === undefined) add(p.path, p.heading);
  for (const s of r.sources ?? []) if (s.kind === "note" && s.root === undefined && ![...was.values()].some(w => w.path === s.path)) add(s.path, s.heading);
  for (const w of was.values()) {
    if (r.read?.some(p => p.path === w.path && p.bits !== undefined)) continue; // (searched again as it is asked: services/paper-search.ts)
    const text = isDoc(w.path) ? (await docTexts()?.full(w.path).catch(() => null))?.text : await t.host.readNote?.(w.path).catch(() => null);
    if (typeof text !== "string") continue; // gone: nothing of it goes along
    if (isDoc(w.path)) { out.push({ key: w.path + "#", path: w.path, name: r.read?.find(p => p.path === w.path)?.name ?? r.sources?.find(s => s.path === w.path)?.name ?? noteName(w.path), heading: "", text, snippet: "", terms: [] }); continue; }
    const parts = sectionsOf({ path: w.path, text }), under = /^#{1,6}\s/m.test(w.text) ? [] : parts.filter(p => p.heading === w.heading);
    const whole = !under.length, now = (whole ? parts : under).map(p => (whole && p.heading ? `# ${p.heading}\n` : "") + p.text).join("\n\n");
    if (now) out.push({ key: w.path + "#" + w.heading, path: w.path, name: noteName(w.path), heading: whole ? "" : w.heading, text: cutPart(now, questionTerms(r.request), Math.max(w.text.length, whole ? ATTACH_CHARS : PART_CHARS)), snippet: "", terms: [] });
  }
  return out;
}

/** The first question of a request that still waits at its place: built the way it was, from the note as it is now. */
function firstAgain(t: TaskService, state: EditorState, m: TaskMark, live: Task, found: FoundPart[]): boolean {
  const s = t.host.settings(), doc = state.doc, note = t.host.noteOf(state), at = m.sel ?? m.from, sel = m.sel === undefined ? undefined : { from: m.sel, to: m.from };
  const selected = sel && doc.sliceString(sel.from, sel.to), deep = live.mode === "deep", scope = REF_SCOPES.find(x => x === live.scope) ?? "auto";
  const built = buildNew(doc, { request: live.request, deep, math: live.math, at, to: m.to, selected, where: whereOf(doc.lineAt(at).text, live.math), rules: s.aiRules, style: t.host.styleNote(), ...(live.boxed ? { ref: refText(doc, m.from, scope, sel) } : {}), ...(selected && (live.cells || live.nodes) ? { part: partWords(selected, live) } : {}) });
  const read = live.read;
  live.read = found.map(p => ({ path: p.path, name: p.name, heading: p.heading, ...(p.fits ? { fits: p.fits } : {}) })); // checked again right before sending
  if (t.board.again(live.id, { mode: live.mode, prompt: built.prompt + foundBlock(found), source: live.source, request: live.request, sent: [...sentHere(note, doc, built.here), ...sentFound(found)], partly: built.partly, selected, fresh: true })) return true;
  live.read = read;
  return false;
}

/** Ask round `index` of a discussion again. `view` = the editor at its place (null: it has none, only its rounds go). */
export async function redoRound(t: TaskService, view: EditorView | null, talk: number, index: number): Promise<Followed> {
  const r = t.talks.get(talk)?.rounds[index], ours = () => t.desk.liveOf(talk);
  if (!r) return "no";
  const note = view ? t.host.noteOf(view.state) : "", s = t.host.settings();
  if ((view && aiOffFor(note, s.aiOffPaths)) || !t.host.mayAsk(false)) return "off";
  const found = await othersNow(t, r, ours(), note), live = ours();
  if (live?.asked) return "no"; // AI waits for your reply there: that comes first
  const m = live && !live.loose && live.state === "ready" ? view?.state.field(taskMarks, false)?.find(x => x.id === live.id) : undefined;
  if (view && live && m && r.task === live.id && r.request === live.request && !r.quote) return firstAgain(t, view.state, m, live, found) ? "sent" : "no";
  const files: Attached[] = found.map(p => ({ name: p.heading ? `${p.name} › ${p.heading}` : p.name, path: p.path, text: p.text }));
  return t.follow.followUp(view, talk, r.request, undefined, r.quote, files, true);
}
