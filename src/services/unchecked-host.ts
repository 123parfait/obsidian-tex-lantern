// Why a number in the note has 〔待查〕 behind it: looked up in the discussion it came from (editor/unchecked-mark.ts).
import type { EditorState } from "@codemirror/state";
import { anchorsIn } from "../editor/anchor-field";
import { whyMarked } from "../editor/number-says";
import { talkAnchors } from "../editor/talk-anchors";
import { openTalk } from "../editor/talk-ui";
import { TRACE, type TraceHost } from "../editor/trace-mark";
import type { UncheckedHost } from "../editor/unchecked-mark";
import type { TaskService } from "./task-service";

const bare = (s: string) => s.replace(/\*\*|==|~~|\s/g, "");

export function uncheckedHost(tasks: () => TaskService, traces: TraceHost): UncheckedHost {
  const why = (talk: number, number: string): string | undefined => {
    for (const r of [...(tasks().talks.get(talk)?.rounds ?? [])].reverse()) {
      const m = r.marks?.find(x => (x.is === "number" || x.is === "other") && bare(number).endsWith(bare(r.answer.slice(x.from, x.to))));
      if (m) return whyMarked(r, m);
    }
    return undefined;
  };
  return {
    about: (state: EditorState, at: number, number: string) => {
      const a = state.field(talkAnchors, false)?.find(x => x.from <= at && at <= x.to && tasks().talks.get(x.talk));
      if (a) return { why: why(a.talk, number), open: view => view.dispatch({ effects: openTalk.of(a.talk) }) };
      const trace = [...anchorsIn(state).values()].find(x => x.id.startsWith(TRACE) && x.parts.some(p => p[0] <= at && at <= p[1])), id = trace?.id.slice(TRACE.length), info = id === undefined ? null : traces.info(id);
      return id !== undefined && info?.talk === "ok" ? { open: view => traces.openTalk(view, id) } : {};
    },
  };
}
