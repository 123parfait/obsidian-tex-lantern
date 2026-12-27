// Tab (accept / jump to next box), Ctrl+→ / ⌥→ (one word of gray text), Esc (dismiss), Alt+] / ⌃] (other candidates).
// On the answer of an AI task the same keys act on that answer (editor/task-keys.ts).
import { Prec, StateField } from "@codemirror/state";
import { effectiveKeys } from "../settings/keys";
import { tabOut } from "./math-assist";
import { mayTakeKey, mayTakeSelectionKey } from "./guard";
import { checkNext } from "./line-check";
import { EditorView, keymap } from "@codemirror/view";
import { Notice } from "obsidian";
import { habitId } from "../core";
import type { AiCtx, GhostCtx, LearningCtx } from "../plugin-context";
import { T } from "../i18n";
import { platform } from "../platform";
import { stepPlace } from "./places";

import { Ghost, clearEffect, cycleEffect, slotEffect, slotField, suggestOpen } from "./state";
import { makeTaskKeys } from "./task-keys";
import { lanternPlace, openLantern } from "./lantern";
import { openSearch } from "./search-key";
import { backToBox } from "./ask-stray";
import { openSelBar } from "./sel-bar";
import { vimMode } from "./vim";
import { leave } from "./sel-guard";
import { keyFacts, keyOwner } from "./key-route";
import { acceptWord, isSel, jump, makeAccept, type KeyCtx } from "./keys-accept";
import { pendingTab } from "./talk-pending";
import { downKey, talkKey, upKey } from "./keys-talk";


export function makeKeymap(plugin: GhostCtx & AiCtx & Pick<LearningCtx, "habits" | "watchEdit">, field: StateField<Ghost | null>) {
  const taskKeys = makeTaskKeys(plugin, field);
  const ctx: KeyCtx = { plugin, field, taskKeys };
  const accept = makeAccept(ctx);
  plugin.acceptNow = accept;
  const dismiss = (view: EditorView): boolean => {
    if (suggestOpen() || view.composing) return false; // Esc while composing cancels the input method, not us
    // With Vim keys on, Esc only closes what shows (editor/vim.ts): nothing is cancelled, dropped or counted as
    // "not wanted", and in insert mode the key goes on to Vim, which leaves insert mode with it
    const vim = vimMode(view), did = () => vim !== "insert";
    if (!vim && leave(view)) return true; // a request being written about selected text: it goes, the text is selected again
    const g = view.state.field(field, false);
    if (!g) {
      if (taskKeys.foldOpen(view)) return did(); // a box open at an answer you took: Esc folds it, as at a request
      if (!vim && taskKeys.escClosed(view)) return true;
      if (!view.state.field(slotField, false)) return false;
      view.dispatch({ effects: slotEffect.of(null) });
      return did();
    }
    const s = g.items[g.index];
    // An AI task: Esc closes a finished answer (it stays ready at its request), and cancels one not finished
    if (s?.task !== undefined) return taskKeys.esc(view, s, !!vim) && did();
    if (!vim) plugin.cancelAi(view); // drop an AI answer still on its way (in this editor only)
    if (s?.id.startsWith("check:")) { view.dispatch({ effects: clearEffect.of(null) }); checkNext(view); return did(); } // skip this one
    if (!vim && s && !s.id.startsWith("ai") && !s.keepHint && plugin.habits.skip(habitId(s), plugin.settings.muteAfter)) {
      new Notice(T(`以后不再提示：${s.label ?? s.hint.slice(0, 20)}（设置里可以恢复）`, `Won't suggest this again: ${s.label ?? s.hint.slice(0, 30)} (restore in settings)`), 6000);
    }
    if (!vim) void plugin.saveNow();
    view.dispatch({ effects: clearEffect.of(null) });
    return did();
  };

  plugin.dismissNow = dismiss;

  // The buttons on a phone: other versions of an answer, or the other choices of a request about to be sent
  plugin.taskDo = (view, what) => (what === "prev" || what === "next" ? cycle(what === "prev" ? -1 : 1)(view) : taskKeys.run(view, what));
  const cycle = (dir: number) => (view: EditorView): boolean => {
    const g = view.state.field(field, false);
    const s = g ? g.items[g.index] : null;
    // On the answer of an AI task these keys show its other versions (only there: rule of the 0.5.0 keys)
    if (s?.task !== undefined && (s.id === "task" || s.id === "task-box")) return taskKeys.step(view, dir);
    if (!g || !s || g.items.length < 2 || !(isSel(s) ? mayTakeSelectionKey(view, s.from, s.to ?? s.pos) : mayTakeKey(view))) return false;
    view.dispatch({ effects: cycleEffect.of(dir) });
    plugin.settings.learned["cycle"] = (plugin.settings.learned["cycle"] ?? 0) + 1; // used it: the "more options" note can go
    return true;
  };

  // Keys from the settings (defaults per OS in settings/keys.ts). Each only acts while gray text or boxes are showing.
  const k = effectiveKeys(plugin.settings.keys);
  const intoTalk = (v: EditorView) => talkKey(plugin, v), downIntoTalk = (v: EditorView) => downKey(plugin, v);
  // Layers 1–3 of the key order (editor/key-route.ts): composing, a box of its own, a small editor keep the key
  const free = (v: EditorView) => keyOwner(keyFacts(v, true)) === "ghost";
  const gated = (run: (v: EditorView) => boolean) => (v: EditorView) => free(v) && run(v);
  return Prec.highest(keymap.of([
    { key: k.accept, run: gated(v => pendingTab(v) || accept(v) || jump(v) || (k.accept === "Tab" && tabOut(plugin, v))) },
    ...(platform.touch ? [{ key: "Shift-Tab", run: gated(v => !!v.state.field(slotField, false)?.all && stepPlace(v, -1)) }] : []),
    { key: k.word, run: gated(v => acceptWord(ctx, accept, v)) },
    { key: k.dismiss, run: gated(dismiss) },
    { key: k.next, run: gated(cycle(1)) },
    { key: k.prev, run: gated(cycle(-1)) },
    { key: "ArrowDown", run: gated(downIntoTalk) },
    { key: "ArrowUp", run: gated(upKey) },
    // The lantern key (desktop; changeable in TeX Lantern's settings): by what is there, never asking AI by itself
    // (spec v0.9 T6): selected text → the selection bar; a question not sent yet → back into it; an empty line where the lantern shows → its menu, as a click on
    // it (real-device test 12-23); else 讨论搜索 (the menu also has it)
    ...(k.ai ? [{ key: k.ai, run: gated(v => openSelBar(v, true) || backToBox(v) || intoTalk(v) || (lanternPlace(v.state) !== null && openLantern(v, true)) || openSearch(v) || openLantern(v, true)) }] : []),
  ]));
}
