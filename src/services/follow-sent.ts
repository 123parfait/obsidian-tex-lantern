// 「查看发送内容」 under a discussion's box in a tab (stage 3 S7): the very text the next question would go with, built
// the way it really goes (the note as you chose it under the box, then the earlier rounds). Nothing is sent from here.
import type { EditorState } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import type { Attached } from "../context/attached";
import { aboutAll, aboutFor, aboutText } from "../context/identity";
import { withAbout, withBlock } from "../context/prompts";
import type { AboutThing } from "../core/thing-text";
import { type Built, buildNext } from "../context/request";
import { refText } from "../context/scope";
import { talkAnchors } from "../editor/talk-anchors";
import { taskMarks } from "../editor/task-marks";
import { FREE_NOTE } from "../discuss/free-note";
import { sentFiles, sentHere } from "../context/sent";
import { type FollowHow, NO_NOTE } from "./follow-types";
import { citeBlock, quotedIn, textsOf, withTalk } from "./task-prompt";
import type { FollowUps } from "./task-follow";
import { aboutAt } from "./thing-talk";

/** The part of the note chosen for the next question (none = as much as its kind takes). */
export function refOf(state: EditorState, how: FollowHow | undefined, at: number) {
  if (!how?.ref || how.ref === "auto") return {};
  return { ref: refText(state.doc, at, how.ref) };
}

/** What would go to AI if the line of discussion `talk` were sent now (`view` = the editor at its place, if any). */
export function sentText(f: FollowUps, view: EditorView | null, talk: number, text: string, quote?: string, files?: Attached[]): string {
  const d = f.d, tk = d.talks.get(talk), s = d.settings(), how = f.hows.get(talk), request = text.trim() || "…";
  const base = { request, deep: true, math: false, quote, files, rules: s.aiRules, style: d.styleNote() };
  let prompt: string, built: Built, about: AboutThing | undefined;
  const live = d.liveOf(talk);
  if (!view || f.floats.has(talk)) ({ prompt } = built = buildNext(NO_NOTE, { ...base, at: 0, to: 0, ...(tk?.note.startsWith(FREE_NOTE) ? { free: true } : {}) }));
  else {
    const state = view.state, m = state.field(taskMarks, false)?.find(x => d.board().get(x.id)?.talk === talk), a = state.field(talkAnchors, false)?.find(x => x.talk === talk);
    const at = m ? m.sel ?? m.from : a?.to ?? 0, to = m?.to ?? a?.to ?? 0;
    ({ prompt } = built = buildNext(state.doc, { ...base, at, to, ...refOf(state, how, at) }));
    if (!m && a) about = aboutAt(state, a.from, a.to);
    // what is said about the note, as it goes when sent
    prompt = withAbout(prompt, aboutText(aboutFor(aboutAll(d.noteOf(state), state.doc, to), s.aiContext)));
  }
  const old = d.changedIn?.(talk) ?? new Set();
  const asked = { mode: "deep" as const, math: false, note: tk?.note ?? "", partly: built.partly, sent: [...(view ? sentHere(d.noteOf(view.state), view.state.doc, built.here) : []), ...sentFiles(files)] };
  return withBlock(withTalk(prompt, d.talks, { id: live?.id ?? -1, talk, asking: request, prompt, ...(about ? { thing: about } : {}) }, old), citeBlock(asked, textsOf(asked, quotedIn(d.talks, talk, old), s.aiOffPaths)));
}
