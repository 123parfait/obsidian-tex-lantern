// AI rewrote selected text (user 12-27): its changes show right in that text, one Tab takes them, one Ctrl+Z gives the
// text back. A stand-in editor and a fake AI only.
import { eq } from "./harness";
import { setup, tick } from "./task-kit";
import { picksOf, reviewKey, shownRewrite } from "../src/editor/review";
import { rewriteSays } from "../src/editor/review-bar";
import { rewriteOf, withChanges } from "../src/editor/review-hunks";

const start = async (old: string, neu: string, asked = "rewrite") => {
  const k = setup();
  const e = k.editor(old + "\n\nNext.", 0);
  k.tasks.sendAt(e.view, old.length, asked, false, undefined, { from: 0, to: old.length });
  await tick();
  k.sent[0].ok(neu); await tick();
  e.moveTo(old.length);
  const s = { k, e, old, key: (x: Parameters<typeof reviewKey>[1]) => reviewKey(e.view, x), get on() { return shownRewrite(e.v.state); }, get line() { return e.doc.split("\n")[0]; },
    get at() { return picksOf(e.v.state, s.on!).at; }, get says() { return rewriteSays(s.on!.changes!, picksOf(e.v.state, s.on!).off); } };
  return s;
};
const A = "The model is fast and the data is clean in every single test we ran.", B = "The model is quick and the data is clean in every single test we did.";

await (async () => {
  const s = await start(A, B);
  eq("the changes show by themselves, nothing is written", [s.on?.changes?.hunks.map(h => [h.old, h.insert]), s.line], [[["fast", "quick"], ["ran", "did"]], A]);
  eq("one Tab takes all of them, the rewrite is done", [s.e.tab(), s.line, s.k.tasks.board.size, s.on], [true, B, 0, null]);
  s.e.undo();
  eq("one Ctrl+Z: your text as it was", s.e.doc, A + "\n\nNext.");
})();

await (async () => {
  const s = await start(A, B);
  eq("Esc: closed, the text as it was, the rewrite still waits there", [s.e.esc(), s.on, s.line, s.k.tasks.board.size], [true, null, A, 1]);
  eq("…Tab shows it again, and writes nothing", [s.e.tab(), !!s.on, s.line], [true, true, A]);
  s.e.moveTo(s.e.doc.length);
  eq("the cursor elsewhere: nothing shows, nothing is written", [s.on, s.line], [null, A]);
  s.e.moveTo(A.length);
  eq("…back at its place: there it is", !!s.on, true);
  s.e.type("x");
  eq("writing on there: only what you typed is added", s.e.doc, A + "x\n\nNext.");
})();

await (async () => {
  const s = await start(A, B);
  eq("Enter and → are the editor's as long as you went to no change", [s.key("turn"), s.key("right")], [false, false]);
  eq("← goes to the last change, ← to the one before, and no further", [s.key("left"), s.at, s.key("left"), s.at, s.key("left"), s.at], [true, 1, true, 0, true, 0]);
  s.key("turn");
  eq("Enter: your words back at that one, the text itself untouched", [picksOf(s.e.v.state, s.on!).off, s.line], [[0], A]);
  s.key("turn"); eq("…Enter again: the new ones", picksOf(s.e.v.state, s.on!).off, []);
  s.key("turn"); s.key("right"); s.key("right");
  eq("→ past the last: at none again", s.at, -1);
  s.e.tab();
  eq("Tab: only what was not put back", s.line, "The model is fast and the data is clean in every single test we did.");
})();

await (async () => {
  const s = await start(A, B);
  s.key("left"); s.key("turn"); s.key("left"); s.key("turn");
  eq("all put back, Tab: nothing is written, the rewrite waits", [s.e.tab(), s.line, s.on, s.k.tasks.board.size], [true, A, null, 1]);
})();

await (async () => {
  const s = await start("准确率为 94.2%，方法很简单，不考虑温度影响，结果稳定。", "准确率为 95.2%，方法相当简单，考虑温度影响，结果稳定。", "改得更通顺");
  eq("a number AI changed by itself: told, and only that", s.says, { warn: "94.2% 变成了 95.2%，你没让它改", plain: "" });
  eq("…it does not hold you back: one Tab, as AI wrote it (never 数字待查 over your own words)", [s.e.tab(), s.line], [true, "准确率为 95.2%，方法相当简单，考虑温度影响，结果稳定。"]);
})();

await (async () => {
  const s = await start("粉 18 g，水 270 g，水温 88 ℃。", "粉 18 mg，水 270 mg，水温 88 ℃。", "将g改成mg");
  eq("将g改成mg, taken at its word: quietly told, one Tab", [s.says, s.e.tab(), s.line], [{ warn: "", plain: "只换了单位，数值没换算" }, true, "粉 18 mg，水 270 mg，水温 88 ℃。"]);
})();

await (async () => {
  const s = await start(A, A);
  eq("AI changed nothing: said so, Tab writes nothing", [s.on, /不用改/.test(s.e.ghost?.hint ?? ""), s.e.tab(), s.e.doc], [null, true, true, A + "\n\nNext."]);
})();

// Every change taken = what AI wrote, none = your text; a number in two changes is one change
{
  const pairs = [["一共 15 克粉，每杯 200 ml，喝 3 杯。", "一共 20 克咖啡粉，每杯 250 毫升，喝 4 杯。"], ["a 1.5 kg bag", "a 2.5 g bag"], ["$x^2$ 很大", "$x^3$ 很大，也很快"], ["短句。", "完全不同的一句很长很长的话，说的是另一件事。"], ["2 分 30 秒", "2 分 45 秒"], ["", "新的"], ["旧的", ""]];
  eq("all / none of the changes", pairs.filter(([o, n]) => { const r = rewriteOf(o, n, "改"); return withChanges(r, []).text !== n || withChanges(r, r.hunks.map((_, i) => i)).text !== o; }), []);
}
