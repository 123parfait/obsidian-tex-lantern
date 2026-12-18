// 0.5.0 acceptance rule: every AI interaction works the same way on Windows, Mac, Linux and phones — each with its
// own keys (or buttons), never one platform's keys shown on another. The same script is played on each of them.
import { eq } from "./harness";
import { setup, tick } from "./task-kit";
import { mobile, platform, usePlatform } from "../src/platform";
import { windows } from "../src/platform/windows";
import { mac } from "../src/platform/mac";
import { linux } from "../src/platform/linux";
import { effectiveKeys } from "../src/settings/keys";
import { KEYS, setKeyLabels, setLang } from "../src/i18n";

const was = platform;
setLang("zh");
const use = (p: typeof was) => {
  usePlatform(p);
  setKeyLabels(effectiveKeys({}));
  if (p.touch) { KEYS.accept = "✓"; KEYS.dismiss = "✕"; } // as main.ts does on touch devices
};

const expected = {
  windows: { prev: "Alt+[", next: "Alt+]", other: "Ctrl-]" },
  mac: { prev: "⌃[", next: "⌃]", other: "Alt-]" },
  linux: { prev: "Alt+[", next: "Alt+]", other: "Ctrl-]" },
};

for (const p of [windows, mac, linux]) {
  use(p);
  const want = expected[p.id as keyof typeof expected];
  const k = effectiveKeys({});
  const all = [k.accept, k.word, k.next, k.prev, k.dismiss, k.ai];
  eq(`${p.id}: every key is set and no two actions share one`, [all.every(Boolean), new Set(all).size], [true, all.length]);

  const { editor, sent, tasks } = setup();
  const e = editor(";;三步说明");
  tasks.send(e.view, 0, "三步说明");
  sent[0].ok("第一步。\n\n第二步。\n\n第三步。"); await tick();
  eq(`${p.id}: a long answer is one answer: no word about pieces, and the word key takes nothing out of it`, [/段|piece/.test(e.ghost?.hint ?? ""), e.keydown(k.word), e.doc], [false, false, ";;三步说明"]);
  e.type(";;短一点"); e.tab();
  sent[1].ok("三步，很短。"); await tick();
  eq(`${p.id}: the hint names its version keys`, e.ghost?.hint.includes(`${want.prev} 上一版，${want.next} 下一版`), true);
  eq(`${p.id}: another platform's version key does nothing here`, [e.keydown(want.other), e.ghost?.insert], [false, "三步，很短。"]);
  eq(`${p.id}: the version keys step through the versions`, [e.keydown(k.prev), e.ghost?.insert.startsWith("第一步"), e.keydown(k.next), e.ghost?.insert], [true, true, true, "三步，很短。"]);
  eq(`${p.id}: Tab takes the version shown, Esc is not needed`, [e.tab(), e.doc], [true, "三步，很短。"]);

  // with no AI task the same keys are left alone
  const n = editor("普通的一行");
  eq(`${p.id}: without a task none of these keys is taken`, [n.keydown(k.word), n.keydown(k.prev), n.keydown(k.next)], [false, false, false]);
}

// Phones and tablets: buttons instead of keys, so hints name no keys at all
{
  use(mobile);
  const { editor, sent, tasks } = setup();
  const e = editor(";;三步说明");
  tasks.send(e.view, 0, "三步说明");
  eq("phone: while AI works the hint says ✕ cancels", [/✕ 取消/.test(e.ghost?.hint ?? ""), /Esc/.test(e.ghost?.hint ?? "")], [true, false]);
  sent[0].ok("第一步。\n\n第二步。"); await tick();
  eq("phone: the answer's hint names no keys (the buttons say it)", [e.ghost?.id, /Ctrl|Alt|⌥|⌃|Tab|Esc/.test(e.ghost?.hint ?? "")], ["task", false]);
  e.type(";;短一点");
  eq("phone: a change is sent with ✓", [/按 ✓ 发给 AI：是问题就只回答，要改才重写（✕ 不问了）/.test(e.ghost?.hint ?? "")], [true]);
  e.tab();
  sent[1].ok("短。"); await tick();
  eq("phone: the buttons do what the version keys do", [e.key("prev"), e.ghost?.insert, e.key("next"), e.ghost?.insert], [true, "第一步。\n\n第二步。", true, "短。"]);
  const f = editor(";;画个图");
  tasks.send(f.view, 0, "画个图");
  sent[sent.length - 1].no(new Error("NO_NETWORK")); await tick();
  eq("phone: a failed request says ✓ tries again", [/按 ✓ 再试一次（✕ 取消）/.test(f.ghost?.hint ?? ""), /连不上/.test(f.ghost?.hint ?? "")], [true, true]);
}
// 0.5.1 on every platform: the choice about pictures, a question back from AI, and how many requests run at once
for (const p of [windows, mac, linux]) {
  use(p);
  const want = expected[p.id as keyof typeof expected], k = effectiveKeys({});
  const { editor, sent, tasks } = setup();
  const e = editor("![[图一.png]]\n\n");
  e.type(";;;这张图说明了什么");
  eq(`${p.id}: the picture line names this platform's key for the other choices`, [e.ghost?.pics, e.ghost?.sends?.includes(`按 ${want.next} 换`)], ["once", true]);
  eq(`${p.id}: that key steps through the choices, the other platform's does not`, [e.keydown(k.next), e.ghost?.pics, e.keydown(k.prev), e.ghost?.pics], [true, "always", true, "once"]);
  e.tab(); await tick(); await tick();
  eq(`${p.id}: Tab sends it with the picture`, sent[0]?.how.images?.length, 1);
  e.fold(); // the box folded: the gray text at the request says it
  sent[0].ok("<ask>要比较哪两组？</ask>"); await tick();
  eq(`${p.id}: a question back: one short line at the folded request, Tab opens the box (the question is read and answered there), nothing taken`, [e.ghost?.id, e.ghost?.hint, e.tab(), e.ghost?.id, tasks.board.size], ["task-fold", "AI 想先问你 · Tab 打开", true, "task-box", 1]);
  e.type(";;第一组和第二组"); e.tab(); await tick(); await tick();
  eq(`${p.id}: the reply goes as the next round, without the picture`, [sent.length, sent[1]?.how.images, sent[1]?.prompt.includes("Their reply: 第一组和第二组")], [2, undefined, true]);
}
{
  use(mobile);
  const { editor, sent, tasks, s } = setup();
  s.aiBackend = "openai"; // a phone reaches AI through a web service only
  const e = editor("![[图一.png]]\n\n");
  e.type(";;;这张图说明了什么");
  eq("phone: the picture line names a button, no keys", [e.ghost?.sends?.includes("点「换一种」换"), /Alt|Ctrl|⌃|⌥/.test(e.ghost?.sends ?? "")], [true, false]);
  eq("phone: the button steps through the choices", [e.key("next"), e.ghost?.pics, e.key("next"), e.ghost?.pics, e.key("prev"), e.ghost?.pics], [true, "always", true, "none", true, "always"]);
  e.key("prev");
  e.tab(); await tick(); await tick();
  eq("phone: ✓ sends it with the picture", [sent[0]?.how.images?.length, sent[0]?.how.lanes], [1, 3]);
  e.fold(); // the box folded: the gray text at the request says it
  sent[0].ok("<ask>要比较哪两组？</ask>"); await tick();
  eq("phone: a question back names ✓, no keys", [e.ghost?.id, e.ghost?.hint, /Tab|Esc/.test(e.ghost?.hint ?? "")], ["task-fold", "AI 想先问你 · 点 ✓ 打开", false]);
  for (const r of ["一", "二", "三"]) { const n = editor(";;" + r, undefined, r + ".md"); tasks.send(n.view, 0, r); }
  eq("phone: three requests at once through a web service", [tasks.board.load().running, tasks.board.load().queued], [3, 0]);
}
use(was);
