// 0.5.0 acceptance rule: every AI interaction works the same way on Windows, Mac, Linux and phones — each with its
// own keys (or buttons), never one platform's keys shown on another. The same script is played on each of them.
import { eq } from "./harness";
import { setup, tick } from "./task-kit";
import { mobile, platform, usePlatform } from "../src/platform";
import { windows } from "../src/platform/windows";
import { mac } from "../src/platform/mac";
import { linux } from "../src/platform/linux";
import { effectiveKeys } from "../src/settings/keys";
import { backKey } from "../src/editor/task-keys";
import { KEYS, setKeyLabels, setLang } from "../src/i18n";

const was = platform;
setLang("zh");
const use = (p: typeof was) => {
  usePlatform(p);
  setKeyLabels(effectiveKeys({}));
  if (p.touch) { KEYS.accept = "✓"; KEYS.dismiss = "✕"; } // as main.ts does on touch devices
};

const expected = {
  windows: { piece: "Ctrl+→", back: "Ctrl+←", prev: "Alt+[", next: "Alt+]", other: "Alt-ArrowRight" },
  mac: { piece: "⌥→", back: "⌥←", prev: "⌃[", next: "⌃]", other: "Ctrl-ArrowRight" },
  linux: { piece: "Ctrl+→", back: "Ctrl+←", prev: "Alt+[", next: "Alt+]", other: "Alt-ArrowRight" },
};

for (const p of [windows, mac, linux]) {
  use(p);
  const want = expected[p.id as keyof typeof expected];
  const k = effectiveKeys({}), back = backKey(k.word) ?? "";
  const all = [k.accept, k.word, back, k.next, k.prev, k.dismiss, k.ai];
  eq(`${p.id}: every key is set and no two actions share one`, [all.every(Boolean), new Set(all).size], [true, all.length]);

  const { editor, sent, tasks } = setup();
  const e = editor(";;三步说明");
  tasks.send(e.view, 0, "三步说明");
  sent[0].ok("第一步。\n\n第二步。\n\n第三步。"); await tick();
  eq(`${p.id}: the hint names this platform's piece key`, [e.ghost?.hint.includes(`${want.piece} 只收亮着的这一段`), /Tab|✓/.test(e.ghost?.hint ?? "")], [true, false]);
  eq(`${p.id}: another platform's piece key does nothing here`, [e.keydown(want.other), e.doc], [false, ";;三步说明"]);
  eq(`${p.id}: its own piece key takes the lit piece`, [e.keydown(k.word), e.doc.startsWith("第一步。")], [true, true]);
  eq(`${p.id}: the hint names its piece-back key`, e.ghost?.hint.includes(`${want.back} 撤回上一段`), true);
  eq(`${p.id}: the piece-back key puts it back`, [e.keydown(back), e.doc], [true, ";;三步说明"]);
  e.type(";;短一点"); e.tab();
  sent[1].ok("三步，很短。"); await tick();
  eq(`${p.id}: the hint names its version keys`, e.ghost?.hint.includes(`${want.prev} 上一版，${want.next} 下一版`), true);
  eq(`${p.id}: the version keys step through the versions`, [e.keydown(k.prev), e.ghost?.insert.startsWith("第一步"), e.keydown(k.next), e.ghost?.insert], [true, true, true, "三步，很短。"]);
  eq(`${p.id}: Tab takes the version shown, Esc is not needed`, [e.tab(), e.doc], [true, "三步，很短。"]);

  // with no AI task the same keys are left alone
  const n = editor("普通的一行");
  eq(`${p.id}: without a task none of these keys is taken`, [n.keydown(k.word), n.keydown(back), n.keydown(k.prev), n.keydown(k.next)], [false, false, false, false]);
}

// Phones and tablets: buttons instead of keys, so hints name no keys at all
{
  use(mobile);
  const { editor, sent, tasks } = setup();
  const e = editor(";;三步说明");
  tasks.send(e.view, 0, "三步说明");
  eq("phone: while AI works the hint says ✕ cancels", [/✕ 取消/.test(e.ghost?.hint ?? ""), /Esc/.test(e.ghost?.hint ?? "")], [true, false]);
  sent[0].ok("第一步。\n\n第二步。"); await tick();
  eq("phone: the answer's hint names no keys (the buttons say it)", [/分 2 段/.test(e.ghost?.hint ?? ""), /Ctrl|Alt|⌥|⌃|Tab|Esc/.test(e.ghost?.hint ?? "")], [true, false]);
  eq("phone: the buttons do what the keys do", [e.key("piece"), e.doc.startsWith("第一步。"), e.key("back"), e.doc], [true, true, true, ";;三步说明"]);
  e.type(";;短一点");
  eq("phone: a change is sent with ✓", [/按 ✓ 让 AI 按这个要求改这一版（✕ 不改了）/.test(e.ghost?.hint ?? "")], [true]);
  const f = editor(";;画个图");
  tasks.send(f.view, 0, "画个图");
  sent[sent.length - 1].no(new Error("NO_NETWORK")); await tick();
  eq("phone: a failed request says ✓ tries again", [/按 ✓ 再试一次（✕ 取消）/.test(f.ghost?.hint ?? ""), /连不上/.test(f.ghost?.hint ?? "")], [true, true]);
}
use(was);
