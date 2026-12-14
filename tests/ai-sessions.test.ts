// Each editor has its own AI requests (src/services/ai-service.ts). From the 0.4.2 architecture review: with one
// global counter, a request in the right pane dropped the answer of the left one (which kept showing "AI is thinking"),
// Esc in one pane cancelled the other's, and an old request that failed cleared gray text that came after it.
import { EditorState, StateField, Transaction, TransactionSpec } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { eq } from "./harness";
import { AiService } from "../src/services/ai-service";
import { Ghost, clearEffect, setEffect } from "../src/editor/state";
import { migrateSettings } from "../src/settings/settings";

const field = StateField.define<Ghost | null>({
  create: () => null,
  update: (v, tr) => { for (const e of tr.effects) { if (e.is(setEffect)) v = e.value; if (e.is(clearEffect)) v = null; } return v; },
});

/** An editor that is just enough for the AI service: its state, dispatch, and whether it is still on screen. */
function editor(doc: string) {
  const v = {
    state: EditorState.create({ doc, selection: { anchor: doc.length }, extensions: field }),
    dom: { isConnected: true },
    dispatches: 0,
    dispatch(spec: TransactionSpec | Transaction) { v.dispatches++; v.state = v.state.update(spec).state; },
  };
  return v;
}
const ghost = (v: { state: EditorState }) => v.state.field(field)?.items[0]?.id ?? null;
const view = (v: unknown) => v as EditorView;

/** Requests wait until the test answers them (or fails them). */
function setup() {
  const s = migrateSettings(null); s.aiConsent = true; s.aiReady = true; s.aiBackend = "claude"; s.aiBudget = "smart";
  const svc = new AiService({ settings: s, ghostField: field, saveSoon() {}, saveNow: async () => {}, styleNote: () => "" });
  const waiting: { ok: (t: string) => void; fail: (e: Error) => void }[] = [];
  (svc.client as unknown as { ask: unknown }).ask = () => new Promise<string>((ok, fail) => waiting.push({ ok, fail }));
  return { svc, waiting };
}
const answer = '{"replace": 0, "insert": "x^{2}", "hint": "平方"}';
const tick = () => new Promise(r => setTimeout(r, 0));

await (async () => {
  // Two panes ask at the same time: both get their own answer
  {
    const { svc, waiting } = setup();
    const a = editor("左边 "), b = editor("右边 ");
    const pa = svc.suggest(view(a)), pb = svc.suggest(view(b));
    eq("split: both show AI is thinking", [ghost(a), ghost(b)], ["ai-wait", "ai-wait"]);
    waiting[0].ok(answer); waiting[1].ok(answer); await pa; await pb;
    eq("split: right pane's request does not drop the left one's answer", [ghost(a), ghost(b)], ["ai", "ai"]);
  }
  // Esc in one pane cancels only that pane's request
  {
    const { svc, waiting } = setup();
    const a = editor("左边 "), b = editor("右边 ");
    const pa = svc.suggest(view(a)), pb = svc.suggest(view(b));
    svc.cancel(view(b)); b.dispatch({ effects: clearEffect.of(null) });
    waiting[0].ok(answer); waiting[1].ok(answer); await pa; await pb;
    eq("split: Esc on the right keeps the left answer, drops the right one", [ghost(a), ghost(b)], ["ai", null]);
  }
  // A request that fails after other gray text came: that gray text stays
  {
    const { svc, waiting } = setup();
    const a = editor("左边 ");
    const pa = svc.suggest(view(a));
    a.dispatch({ effects: setEffect.of({ items: [{ id: "local", from: 3, pos: 3, insert: "y", replace: false, hint: "", math: false }], index: 0 }) });
    waiting[0].fail(new Error("timeout")); await pa;
    eq("failure: newer local gray text is not cleared", ghost(a), "local");
  }
  // An older request of the same pane fails after a newer one started: the newer one's wait stays, then it answers
  {
    const { svc, waiting } = setup();
    const a = editor("左边 ");
    const p1 = svc.suggest(view(a)), p2 = svc.suggest(view(a));
    waiting[0].fail(new Error("timeout")); await p1;
    eq("failure: an older request does not clear the newer one's wait", ghost(a), "ai-wait");
    waiting[1].ok(answer); await p2;
    eq("failure: the newer request still shows its answer", ghost(a), "ai");
  }
  // Timeout, busy, no answer: the request's own wait goes. Asked with the AI key: a word at the cursor says why
  // (in place of the wait, not a corner notice); sent by itself on a pause: nothing is left there
  for (const [name, end] of [["timeout", (w: { fail: (e: Error) => void }) => w.fail(new Error("timeout"))], ["busy", (w: { fail: (e: Error) => void }) => w.fail(new Error("busy"))], ["no answer", (w: { ok: (t: string) => void }) => w.ok("nothing")]] as const) {
    for (const auto of [false, true]) {
      const { svc, waiting } = setup();
      const a = editor("左边 ");
      const p = svc.suggest(view(a), auto);
      (end as (w: unknown) => void)(waiting[0]); await p;
      eq(`end: ${name}${auto ? " (by itself)" : ""} ends its own wait`, ghost(a), auto ? null : "ai-error");
    }
  }
  // ";;" asked by itself after a pause and out of time: said at the cursor (you wrote ";;" to ask), Tab tries again
  {
    const { svc, waiting } = setup();
    const a = editor(";;三相电机公式");
    const p = svc.ask(view(a), 0, "三相电机公式", true);
    eq("ask: waits with its own hint", ghost(a), "ai-wait");
    waiting[0].fail(new Error("timeout")); await p;
    const g = a.state.field(field)!.items[0];
    eq("ask timeout: said at the cursor", [g.id, /40/.test(g.hint), /Tab/.test(g.hint), g.keepHint], ["ai-error", true, true, true]);
  }
  // A program that cannot use its model: said even for a request sent by itself (waiting would not help)
  {
    const { svc, waiting } = setup();
    let tooOld = 0;
    (svc as unknown as { host: { reportTooOld(): void } }).host.reportTooOld = () => { tooOld++; };
    const a = editor("左边 ");
    const p = svc.suggest(view(a), true);
    waiting[0].fail(new Error("MODEL_UNAVAILABLE")); await p;
    eq("model unavailable: said at the cursor and the ⚠ offers the update", [ghost(a), tooOld], ["ai-error", 1]);
  }
  // The answer came after you moved on: its wait does not stay behind
  {
    const { svc, waiting } = setup();
    const a = editor(";;矩阵求逆");
    const p = svc.ask(view(a), 0, "矩阵求逆");
    a.dispatch({ selection: { anchor: 2 } });
    a.dispatch({ effects: setEffect.of({ items: [{ id: "ai-wait", from: 0, pos: 2, insert: "", hint: "", math: false, replace: true }], index: 0 }) });
    waiting[0].ok("$A^{-1}$"); await p;
    eq("moved: the old wait is cleared", ghost(a), null);
  }
  // A pane closed while its request was on its way: nothing is sent to it
  {
    const { svc, waiting } = setup();
    const a = editor("左边 ");
    const p = svc.suggest(view(a));
    const before = a.dispatches;
    a.dom.isConnected = false;
    waiting[0].ok(answer); await p; await tick();
    eq("closed: no dispatch to a closed editor", a.dispatches, before);
  }
  // ;; requests in two panes, and which kind of request each answer came from
  {
    const { svc, waiting } = setup();
    const a = editor(";;三阶矩阵"), b = editor("右边 ");
    const pa = svc.ask(view(a), 0, "三阶矩阵"), pb = svc.suggest(view(b), true);
    waiting[1].ok(answer); waiting[0].ok("$$\\begin{pmatrix}a\\end{pmatrix}$$"); await pa; await pb;
    eq("split: ;; on the left and a pause request on the right both answer", [ghost(a), ghost(b)], ["ai-ask", "ai"]);
    eq("kind: each answer says what asked for it", [a.state.field(field)?.items[0]?.aiKind, b.state.field(field)?.items[0]?.aiKind], ["manual", "auto"]);
  }
  // Plugin turned off while a request is on its way: the answer is dropped. Switching models is not turning off.
  {
    const { svc, waiting } = setup();
    const a = editor("左边 ");
    const p = svc.suggest(view(a));
    svc.unload();
    waiting[0].ok(answer); await p;
    eq("unload: an answer arriving after the plugin turned off is not shown", ghost(a), "ai-wait");
  }
  // Review (0.4.3): a success arriving after unload still marked AI ready and asked for a save
  {
    const s = migrateSettings(null); s.aiConsent = true; s.aiReady = null; s.aiBackend = "claude"; s.aiBudget = "smart";
    let saves = 0;
    const svc = new AiService({ settings: s, ghostField: field, saveSoon() { saves++; }, saveNow: async () => { saves++; }, styleNote: () => "" });
    let answerNow: ((t: string) => void) | null = null;
    (svc.client as unknown as { ask: unknown }).ask = () => new Promise<string>(ok => { answerNow = ok; });
    const p = svc.suggest(view(editor("左边 ")));
    const sent = answerNow !== null;
    svc.unload();
    (answerNow as ((t: string) => void) | null)?.(answer); await p;
    eq("unload: a late success changes no setting and saves nothing", [sent, s.aiReady, saves], [true, null, 0]);
  }
  {
    const { svc, waiting } = setup();
    const a = editor("左边 ");
    svc.stop(); // another model chosen
    const p = svc.suggest(view(a));
    waiting[0].ok(answer); await p;
    eq("stop: after switching models, answers still show", ghost(a), "ai");
  }
  // ;; answers show while AI writes them (gray, still "AI is writing"); the whole answer replaces them
  {
    const { svc } = setup();
    let done: (t: string) => void = () => {};
    let partial: ((t: string) => void) | undefined;
    (svc.client as unknown as { ask: unknown }).ask = (_p: string, how: { onPartial?: (t: string) => void }) => { partial = how.onPartial; return new Promise<string>(ok => { done = ok; }); };
    const a = editor(";;三阶矩阵");
    const p = svc.ask(view(a), 0, "三阶矩阵");
    partial?.("| a | b |");
    const mid = a.state.field(field)?.items[0];
    done("| a | b |\n| - | - |"); await p;
    eq("stream: the part written so far shows, marked as still writing", [mid?.id, mid?.insert], ["ai-wait", "| a | b |"]);
    eq("stream: then the whole answer", ghost(a), "ai-ask");
  }
})();
