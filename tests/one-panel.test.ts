// S4+ (design boards 7–9): one panel for this note's discussions. What goes into its columns: ready discussions,
// and ones pinned from their place (钉到面板) while AI is still at them. Only fake senders and made-up notes.
import { eq } from "./harness";
import { setup, tick } from "./task-kit";
import { readyIn } from "../src/services/task-hosts";
import { panelPinned, setPanelPinned } from "../src/editor/panel-pin";
import { PAST_TABS, tabName } from "../src/editor/past-panel";
import { panelKeys } from "../src/editor/panel-dom";
import { switchWord } from "../src/editor/lamp-switch";
import { setLang } from "../src/i18n";

setLang("zh");
await (async () => {
  const k = setup();
  const doc = "# Note\n\nOne.\n\nTwo.";
  const e = k.editor(doc, 0);
  const at = (s: string) => e.doc.indexOf(s) + s.length;
  const a = k.tasks.sendAt(e.view, at("One."), "first?", true), b = k.tasks.sendAt(e.view, at("Two."), "second?", true);
  await tick();
  if (typeof a !== "object" || typeof b !== "object") throw new Error("not sent");
  eq("columns: nothing while both are at work", readyIn(k.tasks, e.v.state).length, 0);
  eq("pinned while at work: a column, marked live", readyIn(k.tasks, e.v.state, new Set([b.talk])).map(i => [i.request, !!i.live]), [["second?", true]]);
  k.sent[0].ok("First answer."); await tick();
  eq("ready + pinned: both, the ready one not live", readyIn(k.tasks, e.v.state, new Set([b.talk])).map(i => [i.request, !!i.live]), [["first?", false], ["second?", true]]);
  k.sent[1].ok("Second answer."); await tick();
  eq("once ready: no longer live", readyIn(k.tasks, e.v.state, new Set([b.talk])).map(i => !!i.live), [false, false]);
})();

eq("tabs: 正在想 / 好了 / 以前的, in that order", PAST_TABS.map(tabName), ["正在想", "好了", "以前的"]);
eq("keys table names L (all discussions)", panelKeys().some(([key]) => key === "L"), true);
eq("switch words follow the design", ["all", "open", "off"].map(s => switchWord(s as "all")), ["灯痕：全部显示 ▾", "灯痕：只显示没处理完的 ▾", "灯痕：全部隐藏 ▾"]);
setPanelPinned(true);
eq("钉住 without storage (here): off, nothing breaks", typeof panelPinned(), "boolean");
