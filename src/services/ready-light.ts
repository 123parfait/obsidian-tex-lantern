// An answer came while its note is not on screen: the small light at the bottom right shows a green lantern for a few
// seconds (user 12-25: "lights up, no window pops up"). Pointing at it says whose answer it is; a click goes there and
// opens it. With the note on screen its own 灯痕 says so (editor/lamps.ts) and the light stays as it is. While you are
// in another program it waits until you are back, so it is not over before anybody could see it.
import { type App, MarkdownView } from "obsidian";
import { toggleLamp } from "../editor/lamps";
import { inTab, revealTab } from "../editor/talk-tab-reg";
import { T } from "../i18n";
import { platform } from "../platform";
import { TALK_VIEW, type TalkTabView } from "../ui/talk-tab";
import { openNoteIn } from "./talk-tab-open";
import { lampsIn } from "./task-hosts";
import type { TaskService } from "./task-service";

export interface ReadyLightHost {
  app: App;
  tasks: TaskService;
  /** The light is lit for a few seconds: `words` when you point at it, `go` on a click. */
  lightUp?(words: string, go: () => void): void;
}

/** A moment, so that a request AI asks again by itself (it lacked something) is not taken for its answer. */
const SETTLE_MS = 500;

/** Is there an answer in this discussion you have not looked at, and in which note? (null = no.) */
export function unreadIn(tasks: TaskService, talk: number): { note: string; request: string } | null {
  const t = tasks.board.list().find(x => x.talk === talk && x.state === "ready" && !x.looked), d = tasks.talks.get(talk);
  if (!t && !d?.unread) return null;
  const note = t?.note || d?.note || "";
  return { note, request: t?.asking || t?.request || d?.rounds.at(-1)?.request || "" };
}

/** Its note, or the tab of the discussion, is on screen now. */
function onScreen(app: App, talk: number, note: string): boolean {
  if (inTab(talk)) return app.workspace.getLeavesOfType(TALK_VIEW).some(l => (l.view as TalkTabView).talk === talk && l.view.containerEl.isShown());
  return app.workspace.getLeavesOfType("markdown").some(l => l.view instanceof MarkdownView && l.view.file?.path === note && l.view.containerEl.isShown());
}

async function goThere(h: ReadyLightHost, talk: number, note: string) {
  if (inTab(talk)) { revealTab(talk); return; }
  const view = await openNoteIn(h.app, note, true);
  if (!view) return;
  h.tasks.restore(view); // a note opened just now: its discussions come back at once
  const lamp = lampsIn(h.tasks, view.state).find(l => l.talk === talk);
  if (lamp && unreadIn(h.tasks, talk)) toggleLamp(view, lamp); else view.focus();
}

/** Called with the discussion each time an answer came. */
export function readyLight(h: ReadyLightHost): (talk: number) => void {
  const look = (talk: number) => {
    const a = unreadIn(h.tasks, talk);
    if (!a?.note || onScreen(h.app, talk, a.note)) return;
    if (!activeDocument.hasFocus()) { window.addEventListener("focus", () => look(talk), { once: true }); return; }
    const name = a.note.replace(/^.*\//, "").replace(/\.md$/i, ""), ask = a.request.replace(/\s+/g, " ").trim();
    const short = ask.length > 30 ? ask.slice(0, 30) + "…" : ask;
    h.lightUp?.(T(`「${name}」里的回答好了：${short}（点一下过去看）`, `An answer is ready in “${name}”: ${short} (click to go there)`), () => void goThere(h, talk, a.note));
  };
  return talk => { if (!platform.touch) window.setTimeout(() => look(talk), SETTLE_MS); };
}
