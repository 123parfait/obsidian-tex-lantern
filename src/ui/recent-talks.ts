// "Recent discussions" (command palette): the deep discussions kept on this device, newest first, searched by what
// was asked and what came back. Choosing one opens its note at its place: its request line (the discussion box opens),
// or the answer you took from it. Nothing is sent.
import { App, MarkdownView, SuggestModal, TFile } from "obsidian";
import { EditorView } from "@codemirror/view";
import type { KeptTalk } from "../discuss/history";
import { openTask } from "../editor/task-marks";
import { openTalk } from "../editor/talk-ui";
import type { TaskService } from "../services/task-service";
import { T } from "../i18n";

/** "3 天前" / "3 days ago" (minutes, hours, days). */
export function ago(ms: number, now = Date.now()): string {
  const m = Math.max(0, Math.round((now - ms) / 60_000));
  if (m < 1) return T("刚才", "just now");
  if (m < 60) return T(`${m} 分钟前`, `${m} min ago`);
  const h = Math.round(m / 60);
  if (h < 24) return T(`${h} 小时前`, `${h} h ago`);
  const d = Math.round(h / 24);
  return T(`${d} 天前`, d === 1 ? "1 day ago" : `${d} days ago`);
}

/** The second line of an entry: its note, when, how many rounds, and whether an answer waits. */
export function aboutKept(t: KeptTalk, now = Date.now()): string {
  const name = t.note.replace(/^.*\//, "").replace(/\.md$/i, "");
  const answers = t.rounds.filter(r => !r.asked), waits = answers.length > 0 && !answers[answers.length - 1].taken;
  return [name, ago(t.usedAt, now), T(`${t.rounds.length} 轮`, t.rounds.length === 1 ? "1 round" : `${t.rounds.length} rounds`), waits ? T("答案在等你", "answer waiting") : T("已放进正文", "in the note")].join(" · ");
}

export class RecentTalksModal extends SuggestModal<KeptTalk> {
  constructor(app: App, private tasks: TaskService) {
    super(app);
    this.setPlaceholder(T("搜索最近的讨论（问了什么、回答里的字）", "Search recent discussions (what was asked, words in the answers)"));
    this.emptyStateText = T("没有保存的讨论。;;; 发起的讨论会在这台设备上保存一段时间。", "No discussions kept. Discussions started with ;;; are kept on this device for a while.");
  }
  getSuggestions(query: string): KeptTalk[] { return this.tasks.history.recent(query); }
  renderSuggestion(t: KeptTalk, el: HTMLElement) {
    el.createDiv({ text: t.rounds[0]?.request || t.source });
    el.createDiv({ cls: "tl-recent-about", text: aboutKept(t) });
  }
  onChooseSuggestion(t: KeptTalk) { void jumpTo(this.app, this.tasks, t); }
}

/** Open its note and go to its place (the box of a discussion still at its request line opens). */
async function jumpTo(app: App, tasks: TaskService, t: KeptTalk) {
  const f = app.vault.getAbstractFileByPath(t.note);
  if (!(f instanceof TFile)) return;
  const leaf = app.workspace.getLeaf(false);
  await leaf.openFile(f);
  const mv = leaf.view instanceof MarkdownView ? leaf.view : null;
  const view = (mv?.editor as unknown as { cm?: EditorView } | undefined)?.cm;
  if (!view) return;
  tasks.restore(view); // the discussion comes back now if it did not yet
  const at = tasks.keptAt(view, t.key);
  if (!at) return;
  view.dispatch({ selection: { anchor: at.to }, effects: [openTask.of(null), openTalk.of(at.talk), EditorView.scrollIntoView(at.to, { y: "center" })], userEvent: "select.recent" });
  view.focus();
}
