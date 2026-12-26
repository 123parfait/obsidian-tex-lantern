// The card at the top of the one-minute try note: the three steps with a ✓ each as you do them, and once all are
// done, "all of this happened on this computer" with two buttons. Drawn only (never in the note).
import { type EditorState, type Extension, StateEffect, StateField } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, WidgetType } from "@codemirror/view";
import { editorInfoField } from "obsidian";
import { TRIAL_STEPS, trialDone, trialNames } from "../features/practice/trial";
import { T } from "../i18n";
import { platform } from "../platform";

export interface TrialHost {
  /** Open a new empty note to write in. */
  write(): void;
  /** The practice levels and the rest ("explore more"). */
  more(): void;
  /** The first step worked (from then on, AI may be mentioned). */
  firstDone(): void;
}

const isTrial = (state: EditorState) => trialNames.includes(state.field(editorInfoField, false)?.file?.name ?? "");

class TrialWidget extends WidgetType {
  constructor(readonly done: Record<string, boolean>, readonly host: TrialHost) { super(); }
  eq(o: TrialWidget) { return JSON.stringify(o.done) === JSON.stringify(this.done); }
  toDOM() {
    const el = createDiv({ cls: "tl-trial" });
    const all = TRIAL_STEPS.every(s => this.done[s.id]);
    const steps = el.createDiv({ cls: "tl-trial-steps" });
    TRIAL_STEPS.forEach((s, i) => {
      const ok = this.done[s.id];
      const it = steps.createDiv({ cls: "tl-trial-step" + (ok ? " is-done" : "") });
      it.createSpan({ cls: "tl-trial-mark", text: ok ? "✓" : ["①", "②", "③"][i] });
      it.createSpan({ text: `${T(s.typeZh, s.typeEn)} → ${platform.touch ? T("✓ 用它", "✓ Use it") : "Tab"}` });
    });
    if (!all) return el;
    el.addClass("is-all");
    el.createDiv({ cls: "tl-trial-said", text: T("刚才这些都在本地完成，无需联网，无需配置 AI。", platform.touch ? "All of this happened on this device: no internet, no AI set up." : "All of this happened on this computer: no internet, no AI set up.") });
    const row = el.createDiv({ cls: "tl-trial-acts" });
    const btn = (text: string, run: () => void, cta = false) => {
      const b = row.createEl("button", { text, cls: cta ? "mod-cta" : "" });
      b.addEventListener("mousedown", e => e.preventDefault());
      b.addEventListener("click", e => { e.preventDefault(); run(); });
    };
    btn(T("开始写笔记", "Start writing"), () => this.host.write(), true);
    btn(T("探索更多", "Explore more"), () => this.host.more());
    el.createDiv({ cls: "tl-trial-ai", text: T("想让 AI 帮忙时：打 ;; 插入内容，;;; 讨论问题（要先在设置里选一个 AI，也可以一直不用）。", "When you want AI: type ;; (insert) or ;;; (ask). Pick an AI in the settings first, or never use it.") });
    return el;
  }
  ignoreEvent() { return true; }
}

const kick = StateEffect.define<null>();

export function trialCard(host: TrialHost): Extension {
  let told = false;
  const draw = (state: EditorState): DecorationSet => {
    if (!isTrial(state)) return Decoration.none;
    const done = trialDone(state.doc.toString());
    if (!told && Object.values(done).some(Boolean)) { told = true; queueMicrotask(() => host.firstDone()); }
    return Decoration.set([Decoration.widget({ widget: new TrialWidget(done, host), side: -1, block: true }).range(0)]);
  };
  const field = StateField.define<DecorationSet>({
    create: draw,
    update: (v, tr) => (tr.docChanged || tr.effects.some(e => e.is(kick)) || tr.startState.field(editorInfoField, false) !== tr.state.field(editorInfoField, false) ? draw(tr.state) : v),
    provide: f => EditorView.decorations.from(f),
  });
  return field;
}
