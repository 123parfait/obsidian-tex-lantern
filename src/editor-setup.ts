// The editor parts TeX Lantern adds to every note (main.ts registers them): gray text and its keys, discussions in
// place and in the panel, the request box, formulas, the practice cards. One list, so main.ts only wires.
import type { Extension } from "@codemirror/state";
import type { EditorState } from "@codemirror/state";
import type { PluginContext } from "./plugin-context";
import type { AiService } from "./services/ai-service";
import type { LearningService } from "./services/learning-service";
import type { PracticeService } from "./services/practice-service";
import { platform } from "./platform";
import { slotField } from "./editor/state";
import { matrixCells } from "./editor/matrix-cells";
import { talkDock } from "./editor/talk-dock";
import { touchBar } from "./editor/touch-bar";
import { attachPreview } from "./editor/widget";
import { answers } from "./editor/answer-view";
import { makeGhostField } from "./editor/ghost-field";
import { makeKeymap } from "./editor/keys";
import { makeWatcher } from "./editor/watcher";
import { makeSelectionWatcher } from "./editor/selection";
import { makeLineCheck } from "./editor/line-check";
import { makeLineLeave } from "./editor/line-leave";
import { makeMathView, pairDeleteKeymap } from "./editor/math-assist";
import { makePracticeCards } from "./editor/practice-cards";
import { makeTaskView } from "./editor/task-view";
import { makeTalkBlocks } from "./editor/talk-block";
import { makeReadyPanel } from "./editor/ready-panel";
import { makeSelGuard } from "./editor/sel-guard";
import { contextCarry } from "./editor/context-carry";
import { notesHost } from "./services/attach-notes";
import { panelHost, taskViewHost } from "./services/task-hosts";
import { review } from "./editor/review";
import { makeStays } from "./editor/stays";
import { changeReview } from "./editor/change-review";
import { changeHost } from "./editor/review-host";
import { makeAskBox, trialCard } from "./services/box-host";

/** What the editor parts need of the running plugin. */
export interface EditorHost extends PluginContext {
  readonly aiService: AiService;
  readonly learning: LearningService;
  readonly practice: PracticeService;
  /** The key bindings' own slot (main.ts applyKeys swaps them in place). */
  readonly keymapSlot: Extension[];
  noteOf(state: EditorState): string;
  aiWarm(): void;
}

export function editorParts(p: EditorHost) {
  const field = makeGhostField(p), s = () => p.settings, stays = makeStays({ on: () => s().enabled, answerAt: (st, id) => p.tasks.answerAt(st, id) }, field);
  p.keymapSlot.push(makeKeymap(p, field));
  // The discussion boxes, in place and in the side-by-side panel: one host, one state per discussion
  const boxes = panelHost(p.tasks, () => s().aiPet, notesHost(p.app, () => s().aiOffPaths), st => p.noteOf(st));
  const lamps = taskViewHost(p.tasks, st => p.noteOf(st), () => s().readyTell === "none", () => s().lampShow, () => s().enabled);
  const extensions: Extension[] = [
    contextCarry, field, stays, review(p, field, stays), changeReview(p, field, stays, changeHost(() => p.tasks)), answers(p, field, stays), slotField, ...(platform.touch ? [matrixCells, touchBar(p, field), talkDock(boxes)] : []), makeWatcher(p, field), makeTaskView(lamps, field), makeTalkBlocks(boxes), makeReadyPanel(boxes),
    makeSelGuard({ on: () => s().enabled, trigger: () => s().askTrigger, warm: () => { if (p.aiService.askOn()) p.aiWarm(); } }),
    p.keymapSlot, pairDeleteKeymap(p), makeMathView(p, field), makeSelectionWatcher(p, field), makeLineCheck(p, field), makeLineLeave(p),
    makePracticeCards(p.practice, field, () => s().enabled),
    trialCard({ write: () => void p.practice.newNote(), more: () => void p.practice.open(), firstDone: () => {} }),
    makeAskBox({ settings: s, tasks: p.tasks, aiAskOn: () => p.aiService.askOn(), memory: () => p.learning.memory, shortcuts: () => p.habits.d.short,
      saveNow: () => p.saveNow(), aiWarm: () => p.aiWarm(), openAiSetup: done => p.openAiSetup(done), preview: attachPreview, app: p.app }),
  ];
  return { field, boxes, extensions };
}
