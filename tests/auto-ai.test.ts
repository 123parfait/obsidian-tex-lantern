// Automatic AI requests go through one gate (src/services/ai-gate.ts), checked when a request is scheduled and again
// right before it is sent. These run the real editor watcher (src/editor/watcher.ts) with fake timers.
// Regressions from user testing (v0.3.0): a pause inside a code block sent the code to AI; turning AI off while a
// request was waiting (300 ms after "we have $") still sent it.
import { EditorState, StateField } from "@codemirror/state";
import { eq } from "./harness";
import { autoAiAllowed } from "../src/services/ai-gate";
import { migrateSettings } from "../src/settings/settings";
import { FormulaCache } from "../src/ai/formula-cache";
import { makeWatcher } from "../src/editor/watcher";
import type { Ghost } from "../src/editor/state";

// Fake timers and DOM, just enough for the watcher
let timers: { at: number; fn: () => void; id: number }[] = [];
let nextId = 1;
const g = globalThis as unknown as Record<string, unknown>;
g.window = { setTimeout: (fn: () => void, ms: number) => { const id = nextId++; timers.push({ at: ms, fn, id }); return id; }, clearTimeout: (id: number) => { timers = timers.filter(t => t.id !== id); } };
g.activeDocument = { querySelector: () => null };
const runTimers = () => { const t = timers; timers = []; for (const x of t) x.fn(); };

/** Settings with AI agreed to and working, both automatic switches on. */
const aiOn = () => { const s = migrateSettings(null); s.aiConsent = true; s.aiReady = true; s.aiBackend = "claude"; s.aiFormula = true; s.aiAuto = true; return s; };

function setup() {
  const settings = aiOn();
  const sent = { formula: 0, prose: 0 };
  const plugin = {
    settings,
    trackEdit() { /* not watched here */ },
    formulaCache: new FormulaCache(async () => { sent.formula++; return '{"tex": "", "name": ""}'; }),
    compute: () => [],
    aiSuggest: async () => { sent.prose++; },
  };
  const field = StateField.define<Ghost | null>({ create: () => null, update: v => v });
  const watcher = makeWatcher(plugin as never, field)[0] as unknown as { create(v: unknown): { update(u: unknown): void } };
  /** Type `text` at the end of `doc` the way a keystroke arrives, then let the watcher see it. */
  const type = (doc: string, text: string) => {
    const start = EditorState.create({ doc, selection: { anchor: doc.length } });
    const tr = start.update({ changes: { from: doc.length, insert: text }, selection: { anchor: doc.length + text.length }, userEvent: "input.type" });
    const view = { state: tr.state, composing: false, dispatch() { /* nothing shown in this test */ } };
    const w = watcher.create(view);
    w.update({ docChanged: true, selectionSet: true, changes: tr.changes, transactions: [tr], state: tr.state });
  };
  return { settings, sent, type };
}

// The gate itself
{
  const s = aiOn();
  eq("gate: plain text may ask", autoAiAllowed(s, "prose", "今天写", true), true);
  eq("gate: inside a code block never", autoAiAllowed(s, "prose", "```js\nconst sample = 10", true), false);
  eq("gate: on the ``` line never", autoAiAllowed(s, "prose", "```js", true), false);
  eq("gate: inside `inline code` never", autoAiAllowed(s, "prose", "看 `const a", true), false);
  eq("gate: in the properties block never", autoAiAllowed(s, "prose", "---\ntitle: 实验", true), false);
  eq("gate: formula after the properties block ok", autoAiAllowed(s, "formula", "---\ntitle: x\n---\nwe have $", true), true);
  eq("gate: phones never", autoAiAllowed(s, "formula", "we have $", false), false);
  s.aiConsent = false;
  eq("gate: not agreed → never", autoAiAllowed(s, "formula", "we have $", true), false);
  s.aiConsent = true; s.enabled = false;
  eq("gate: plugin paused → never", autoAiAllowed(s, "formula", "we have $", true), false);
  s.enabled = true; s.aiFormula = false;
  eq("gate: formula switch off → no formula requests", [autoAiAllowed(s, "formula", "we have $", true), autoAiAllowed(s, "rewrite", "三十除以12", true)], [false, false]);
  s.aiAuto = false;
  eq("gate: pause switch off → no prose requests", autoAiAllowed(s, "prose", "今天写", true), false);
}

// User scenario 1: automatic AI on, typing code in a code block and pausing → no request
{
  const t = setup();
  t.type("```js\nconst sample = 1", "0");
  runTimers();
  eq("watcher: pause in a code block sends nothing", t.sent, { formula: 0, prose: 0 });
  t.type("今天做了实验", "，");
  runTimers();
  eq("watcher: pause in plain text asks once (control)", t.sent, { formula: 0, prose: 1 });
}

// User scenario 2: "we have $" schedules a guess; AI is turned off before the timer fires → nothing is sent
{
  const t = setup();
  t.type("we have ", "$");
  eq("watcher: a guess is waiting after \"we have $\"", timers.length > 0, true);
  t.settings.aiConsent = false;
  runTimers();
  eq("watcher: turned off while waiting → nothing sent", t.sent.formula, 0);
  const u = setup();
  u.type("we have ", "$");
  u.settings.enabled = false;
  runTimers();
  eq("watcher: plugin paused while waiting → nothing sent", u.sent.formula, 0);
  const v = setup();
  v.type("we have ", "$");
  runTimers();
  eq("watcher: not turned off → the guess is sent (control)", v.sent.formula, 1);
}
timers = [];
