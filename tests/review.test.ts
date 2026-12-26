// Spec v0.9 T4 逐处审阅: AI rewrote selected text; each change is decided in place, the note is written once at the
// end (one undo), important changes are guarded on Tab. A stand-in editor and a fake AI only.
import { eq } from "./harness";
import { setup, tick } from "./task-kit";
import { reviewKey, reviewOf } from "../src/editor/review";

const start = async (old: string, neu: string | string[]) => {
  const k = setup();
  const e = k.editor(old + "\n\nNext.", 0);
  k.tasks.sendAt(e.view, old.length, "rewrite", false, undefined, { from: 0, to: old.length });
  await tick();
  for (const n of [neu].flat()) { k.sent[k.sent.length - 1].ok(n); await tick(); if (n !== [neu].flat().at(-1)) { k.tasks.revise(e.view, k.tasks.board.list()[0].id); await tick(); } }
  e.moveTo(old.length);
  return { k, e, key: (x: Parameters<typeof reviewKey>[1], rep = false) => reviewKey(e.view, x, rep), get r() { return reviewOf(e.v.state); } };
};

await (async () => {
  const s = await start("The model is fast and the data is clean in every single test we ran.", "The model is quick and the data is clean in every single test we did.");
  eq("Tab on the rewrite opens the review: nothing written yet", [s.e.tab(), s.r?.hunks.length, s.e.doc.startsWith("The model is fast")], [true, 2, true]);
  eq("the cursor is on the first change", s.e.v.state.selection.main.head, s.r?.hunks[0].from);
  s.key("keep");
  eq("Shift+Enter keeps your word, on to the next", [s.r?.hunks[0].d, s.r?.at], [2, 1]);
  s.key("take");
  eq("deciding the last one ends the review: one write with what you took", [s.r, s.e.doc], [null, "The model is fast and the data is clean in every single test we did.\n\nNext."]);
  eq("the rewrite counts as taken", s.k.tasks.board.size, 0);
  s.e.undo();
  eq("one Ctrl+Z: your text as it was", s.e.doc, "The model is fast and the data is clean in every single test we ran.\n\nNext.");
})();

await (async () => {
  const s = await start("准确率为 94.2%，方法很简单，不考虑温度影响，结果稳定。", "准确率为 95.2%，方法相当简单，考虑温度影响，结果稳定。");
  s.e.tab();
  const n = s.r?.hunks.length ?? 0, imp = s.r?.hunks.filter(h => h.why.length).length ?? 0;
  eq("important changes are marked (a number, a negation), ordinary ones are not", [n >= 3, imp], [true, 2]);
  s.key("tab");
  eq("first Tab with important changes not looked at: goes to the first, says so, writes nothing", [!!s.r?.armed, s.r?.hunks[s.r.at].why.length ? true : false, /重要变化/.test(s.r?.say ?? ""), s.e.doc.startsWith("准确率为 94.2%")], [true, true, true, true]);
  s.key("tab", true);
  eq("a held Tab (key repeat) does not count as the second", [!!s.r, s.e.doc.startsWith("准确率为 94.2%")], [true, true]);
  s.key("tab");
  eq("second Tab: all the rest taken (95.2% stands in none of the notes: never written as if it were true)", [s.r, s.e.doc.startsWith("准确率为 [数字待查]，方法相当简单，考虑温度影响")], [null, true]);
})();

await (async () => {
  const s = await start("准确率为 94.2%，不算很高。", "准确率为 94.2%，算很高。");
  s.e.tab();
  s.key("take");
  eq("an important change you took yourself is not asked about again", s.e.doc.startsWith("准确率为 94.2%，算很高"), true);
})();

await (async () => {
  const s = await start("准确率为 94.2%，方法很简单。", "准确率为 95.2%，方法很简单。");
  s.e.tab();
  eq("a number of AI's found nowhere is pointed out", s.r?.hunks.flatMap(h => h.why).includes("待查"), true);
  s.key("keep");
  eq("…and yours stays", s.e.doc.startsWith("准确率为 94.2%"), true);
})();

await (async () => {
  const s = await start("First line typed here. Second part is here.", "First LINE typed here. Second part is THERE.");
  eq("the gray text says Tab reviews (it writes nothing)", s.e.ghost?.reviews, true);
  s.e.tab(); s.key("take");
  s.key("undo");
  eq("Ctrl+Z while reviewing: the review closes, nothing written, what you typed before stays", [s.r, s.e.doc.split("\n")[0], s.k.tasks.board.size], [null, "First line typed here. Second part is here.", 1]);
})();

await (async () => {
  const s = await start("One two three four five six seven eight nine ten eleven.", "One TWO three four five six seven eight nine TEN eleven.");
  s.e.tab(); s.key("take");
  s.key("esc");
  eq("Esc: what you took stays, the rest as you wrote it", [s.r, s.e.doc.split("\n")[0]], [null, "One TWO three four five six seven eight nine ten eleven."]);
})();

await (async () => {
  const s = await start("Alpha beta gamma delta epsilon zeta eta theta iota kappa.", "Alpha BETA gamma delta epsilon zeta eta theta iota kappa.");
  s.e.tab();
  s.key("esc");
  eq("Esc with nothing taken: the note as it was, the rewrite still waits there", [s.e.doc.split("\n")[0], s.k.tasks.board.size], ["Alpha beta gamma delta epsilon zeta eta theta iota kappa.", 1]);
  s.e.moveTo("Alpha beta gamma delta epsilon zeta eta theta iota kappa.".length);
  eq("…Tab opens it again", [s.e.tab(), !!s.r], [true, true]);
})();

// 审阅进度 / 被动恢复 (editor/review-keep.ts): kept per note, back with its decisions, checked at its place again
await (async () => {
  const { keepReview, keptReview, forgetReview, placeOf } = await import("../src/editor/review-keep");
  const { resumeReview } = await import("../src/editor/review");
  const { reviewOwnerAt } = await import("../src/editor/review-host");
  const w = globalThis as unknown as { window?: { localStorage?: unknown } };
  if (w.window && !w.window.localStorage) { const m = new Map<string, string>(); w.window.localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }; }
  const old = "The model is fast and the data is clean in every single test we ran.";
  const s = await start(old, "The model is quick and the data is clean in every single test we did.");
  s.e.tab(); s.key("keep");
  keepReview("n.md", s.r!);
  const k = keptReview("n.md");
  eq("kept: the text, the versions, each decision and where you were", [k?.old, k?.d, k?.at, k?.versions.length], [old, [2, 0], 1, 1]);
  // as after a restart: the review is gone from the editor, the request still waits there
  s.key("esc");
  eq("(the review ended without a write)", s.e.doc.startsWith(old), true);
  eq("its place: where it was", placeOf(s.e.doc, k!), 0);
  eq("its place: text added above moves it", placeOf("Intro.\n\n" + s.e.doc, k!), 8);
  eq("its place: the text changed → none (never a guess)", placeOf(s.e.doc.replace("fast", "slow"), k!), null);
  const o = reviewOwnerAt(() => s.k.tasks)(s.e.view, 0);
  eq("the rewrite it belongs to is found again", o?.owner === s.k.tasks.board.list()[0]?.id, true);
  eq("back: the same changes, the decision made then, on the one you were at", [resumeReview(s.e.view, { ...k!, ...(o ? { owner: o.owner, drop: o.drop } : {}) }), s.r?.hunks.map(h => h.d), s.r?.at], [true, [2, 0], 1]);
  s.key("take");
  eq("…and it ends the same way: one write, the rewrite taken", [s.e.doc.startsWith("The model is fast and the data is clean in every single test we did."), s.k.tasks.board.size], [true, 0]);
  forgetReview("n.md");
  eq("forgotten once it ended", keptReview("n.md"), null);
})();
