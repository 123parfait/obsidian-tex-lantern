// Long notes (0.4.2 architecture review): every part of the plugin that asks "am I in a formula / code block?" on a
// keystroke used to scan the whole text before the cursor again (about 8 scans per keystroke, ~4.5 ms each at 300k
// characters). Now one scan per document version and position is shared (core contextAt).
import { changesOf } from "../src/core/diff";
import { ChangeSet as CS, EditorState, Text as Tx } from "@codemirror/state";
import { trackTyped } from "../src/editor/line-leave";
import { eq, timed } from "./harness";
import { contextAt, mathContext } from "../src/core";
import { textAt } from "../src/services/text-at";
import { fakeApp } from "./fake-app";
import { spokenTail } from "../src/core/spoken/tail";

const para = "今天推导圆的方程，$v_d = R i_d + L \\frac{di_d}{dt}$，然后看 **重点** 和 `code`。\n\n$$\nx^2 + y^2 = r^2\n$$\n\n- [ ] 待办\n";
let big = ""; while (big.length < 300000) big += para;

// The shared scan gives the same answer as a fresh one, and is reused for the same version and place
{
  const doc = big + "最后一行 $x^";
  const st = EditorState.create({ doc, selection: { anchor: doc.length } });
  const a = contextAt(st.doc, doc.length);
  eq("shared scan: same answer as a fresh scan", a, mathContext(doc));
  eq("shared scan: reused on the same keystroke", contextAt(st.doc, doc.length) === a, true);
  const next = st.update({ changes: { from: doc.length, insert: "2$" } }).state;
  eq("shared scan: a new version is scanned again", contextAt(next.doc, next.doc.length).mode, "none");
  eq("shared scan: the suggestion pipeline gets it", textAt(st).ctx === a, true);
}

// One keystroke at the end of a 300k-character note: gray text + the other parts asking. Compared with the old way
// (each part scanning again) on the same machine, so a slow test computer does not matter.
{
  const app = fakeApp();
  const median = (f: (st: EditorState) => void, mark: string) => {
    const times: number[] = [];
    let doc = big + "最后一行 $x";
    let st = EditorState.create({ doc, selection: { anchor: doc.length }, extensions: contextCarry });
    for (let k = 0; k < 15; k++) {
      st = st.update({ changes: { from: doc.length, insert: mark }, selection: { anchor: doc.length + 1 } }).state;
      doc += mark;
      const t0 = performance.now();
      f(st);
      times.push(performance.now() - t0);
    }
    return times.sort((a, b) => a - b)[times.length >> 1];
  };
  // textAt scans once and candidates() without ctx scans again: 2 + 6 = the 8 scans of the old way
  await timed("300k chars: one keystroke takes well under the old way (< 40%)", () => {
  const before = median(st => { const pos = st.selection.main.head; app.service.candidates({ ...textAt(st), ctx: undefined }); for (let i = 0; i < 6; i++) mathContext(st.doc.sliceString(0, pos)); }, "+");
  const now = median(st => { const pos = st.selection.main.head; app.service.compute(st); for (let i = 0; i < 7; i++) contextAt(st.doc, pos); }, "-");
  console.log(`  (300k chars, one keystroke: ${before.toFixed(1)} ms the old way, ${now.toFixed(1)} ms now)`);
  return [now < before * 0.4];
  });
}

// 0.4.3 incremental scan: line states are remembered every ~2000 characters and carried to the next version of the
// note for the part before the edit (editor/context-carry.ts), so a keystroke scans from the last line before the
// cursor. Checked against a fresh scan from the top on random notes with random edits.
import { contextCarry } from "../src/editor/context-carry";
{
  let seed = 7;
  const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
  const bits = ["$", "$$", "```", "~~~", "`", "\\", "\\$", "\n", "\n", "\n", "a b ", "价格 $5 ", "x^2", "> ```", "  ```", "$5 和 $", "\\frac{1}{2}", "文字", "\n$$\n", "```js\n"];
  const piece = (k: number) => { let t = ""; for (let i = 0; i < k; i++) t += bits[rnd(bits.length)]; return t; };
  let bad = 0, checks = 0;
  for (let round = 0; round < 12; round++) {
    let st = EditorState.create({ doc: piece(3000), extensions: contextCarry });
    for (let i = 0; i < 6; i++) contextAt(st.doc, rnd(st.doc.length + 1)); // remember some line states
    contextAt(st.doc, st.doc.length);
    for (let edit = 0; edit < 25; edit++) {
      const len = st.doc.length, from = rnd(len + 1), to = Math.min(len, from + rnd(4));
      st = st.update({ changes: { from, to, insert: rnd(3) ? piece(1 + rnd(3)) : "" } }).state;
      for (let q = 0; q < 4; q++) {
        const pos = q === 0 ? Math.min(st.doc.length, from + rnd(50)) : rnd(st.doc.length + 1);
        checks++;
        const a = contextAt(st.doc, pos), b = mathContext(st.doc.sliceString(0, pos));
        if (a.mode !== b.mode || a.start !== b.start || a.zone !== b.zone) bad++;
      }
    }
  }
  eq(`incremental scan: same answer as scanning from the top (${checks} random checks)`, bad, 0);
}

// A keystroke near the end of a 300k-character note, with the editor carrying line states: compared with scanning
// from the top, on the same machine.
{
  const perKey = (carry: boolean) => {
    let st = EditorState.create({ doc: big, extensions: carry ? contextCarry : [] });
    contextAt(st.doc, st.doc.length); // opening the note: one full scan
    const times: number[] = [];
    for (let k = 0; k < 15; k++) {
      st = st.update({ changes: { from: st.doc.length - 10, insert: "x" } }).state;
      const t0 = performance.now();
      if (carry) contextAt(st.doc, st.doc.length - 9); else mathContext(st.doc.sliceString(0, st.doc.length - 9));
      times.push(performance.now() - t0);
    }
    return times.sort((a, b) => a - b)[times.length >> 1];
  };
  await timed("300k chars: incremental context well under scanning from the top (< 10%)", () => {
    const full = perKey(false), inc = perKey(true);
    console.log(`  (300k chars, context per keystroke: ${full.toFixed(2)} ms from the top, ${inc.toFixed(3)} ms incremental)`);
    return [inc < full * 0.1];
  });
}

// Math said in words: the calculus phrases are only tried when their fixed words are there, and each piece is read
// once (it took 5–15 ms per keystroke on a long line before 0.4.3)
{

  const lines = ["三分之二乘以x的平方加根号五等于", "所以面积是二分之一，x的平方加", "今天测了转速，误差小于百分之二", "\\frac{a}{b} + \\alpha + x的平方除以"];
  await timed("math said in words: a keystroke on a long line stays fast (< 3 ms)", () => {
    const t0 = performance.now();
    for (let i = 0; i < 25; i++) for (const l of lines) spokenTail(l);
    const each = (performance.now() - t0) / 100;
    console.log(`  (math said in words, end of a long line: ${each.toFixed(2)} ms a keystroke)`);
    return [each < 3];
  });
}

// Typing benchmark (0.4.4): every keystroke of a mixed note through the real pipeline, after warmUp() (what the
// plugin does once Obsidian has settled). Median, P95, P99 and the slowest one must stay low.
{
  const app = fakeApp();
  app.service.warmUp();
  const lines = ["# 读书笔记整理", "今天测了转速，误差小于百分之二。", "由欧姆定律可得 $V = IR$。", "所以面积是二分之一，x的平方加一", "三分之二乘以x的平方加根号五等于y",
    "$\\frac{a}{b} + \\alpha + x的平方除以2$", "- [ ] 买牛奶", "| a | b |", "表格里的数据不对，标题是读书笔记，先别改。", "期末复习得分 70/100",
    "The quick brown fox jumps over the lazy dog and x squared plus 1.", "请帮我做个读书笔记表格", ";;x从0到1的积分", "动能 $"];
  await timed("typing benchmark (rule: P95 < 5 ms): median < 1 ms, P95 < 4 ms, P99 < 8 ms, slowest < 30 ms", () => {
  let text = "";
  const times: number[] = [];
  for (let round = 0; round < 3; round++) for (const l of lines) {
    for (const ch of l) {
      text += ch;
      const lineBefore = text.slice(text.lastIndexOf("\n") + 1);
      const t0 = performance.now();
      app.service.candidates({ textBefore: text, lineBefore, lineAfter: "", nextLine: null, pos: text.length, scene: "" });
      times.push(performance.now() - t0);
    }
    text += "\n";
  }
  times.sort((a, b) => a - b);
  const q = (p: number) => times[Math.floor(p * (times.length - 1))];
  console.log(`  (typing ${times.length} keystrokes: median ${q(0.5).toFixed(2)} ms, P95 ${q(0.95).toFixed(2)}, P99 ${q(0.99).toFixed(2)}, max ${times[times.length - 1].toFixed(2)})`);
  return [q(0.5) < 1, q(0.95) < 4, q(0.99) < 8, times[times.length - 1] < 30];
  });
}

// Performance rule (ARCHITECTURE.md): background work keeps the main thread under 8 ms at a time. A 290,000-character
// note full of formulas (the user's worst case: 146–216 ms in one go before 0.4.4) is learned in slices.
import { VaultIndex } from "../src/learning/vault-index";
import { Learner } from "../src/learning/learner";
import { SLICE_MS } from "../src/learning/slices";
await (async () => {
  const line = (i: number) => `由电压方程可得转矩 $T_{${i}} = \\frac{3}{2} p \\psi_f i_q + \\sqrt{3}UI\\cos\\varphi_{${i}}$，再代入 $P = \\omega T$ 得到功率。The induction machine model.\n`;
  let note = "";
  for (let i = 0; note.length < 290000; i++) note += line(i);
  const t0 = performance.now();
  new Learner().setNote("a.md", note);
  const once = performance.now() - t0;
  const pause = () => new Promise<void>(r => setImmediate(r));
  await timed("background learning: no slice over 8 ms", async () => {
    const slices: number[] = [];
    const sl = { budgetMs: SLICE_MS, pause, onSlice: (ms: number) => slices.push(ms) };
    const idx = new VaultIndex({ list: () => ["a.md"], read: async () => note, enabled: () => true, stamp: () => String(slices.length) }, undefined, sl);
    await idx.update("a.md");
    await idx.update("a.md"); // learned again after an edit (the old numbers out, the new in)
    const worst = Math.max(...slices);
    console.log(`  (learning a ${note.length}-char note: ${once.toFixed(0)} ms in one go; in slices the longest ${worst.toFixed(1)} ms)`);
    return [worst < 8];
  });
  // typing on and on: learning goes on in the gaps, in smaller slices, and still finishes (user: "一直打字是不是就读不了了")
  const busySlices: number[] = [];
  let gaps = 0;
  const idx2 = new VaultIndex({ list: () => ["b.md"], read: async () => note, enabled: () => true }, undefined,
    { budgetMs: SLICE_MS, busyBudgetMs: 2, pause, busy: () => true, idle: () => { gaps++; return pause(); }, onSlice: ms => busySlices.push(ms) });
  await idx2.update("b.md");
  eq("typing all the time: the note is still learned, only in the gaps", [idx2.learner.has("b.md"), gaps > 5], [true, true]);
  await timed("typing all the time: slices stay small (< 4 ms)", () => [Math.max(...busySlices.slice(1)) < 4]);
})();

// The same rule for odd notes (user review, 0.5.0: a slice took 21 ms): one 300,000-character line, a huge properties block
await (async () => {
  const pause = () => new Promise<void>(r => setImmediate(r));
  const odd: Record<string, string> = {
    "one long line": "读书笔记系统的参数需要测量，然后设计控制器".repeat(15000),
    "no signs at all": "读书笔记系统参数测量设计控制器".repeat(20000),
    "huge properties": "---\ntags:\n" + "  - 标签\n".repeat(50000) + "---\n正文",
  };
  for (const [name, note] of Object.entries(odd)) {
    await timed(`background learning, ${name}: no slice over 8 ms, still learned`, async () => {
      const slices: number[] = [];
      const idx = new VaultIndex({ list: () => ["o.md"], read: async () => note, enabled: () => true }, undefined, { budgetMs: SLICE_MS, pause, onSlice: ms => slices.push(ms) });
      await idx.update("o.md");
      const worst = Math.max(...slices);
      console.log(`  (${name}: longest slice ${worst.toFixed(1)} ms)`);
      return [worst < 8, idx.learner.has("o.md")];
    });
  }
})();

// Long notes (user 12-19): after pasting a page of 30,000 short lines, every keystroke walked all of them again
// (16.7 ms a key on the user's machine). Only lines typed on are kept now, and only the last few.
{
  let doc = Tx.of(Array.from({ length: 30000 }, () => "短行正文 $x$。"));
  let edited = new Set<number>();
  const paste = CS.of({ from: doc.length, insert: "\n" + Array.from({ length: 30000 }, () => "粘贴进来的一行").join("\n") }, doc.length);
  doc = paste.apply(doc);
  edited = trackTyped(edited, paste, doc, true);
  eq("a pasted page is not kept as typed lines", edited.size, 0);
  await timed("typing after a 30,000-line paste: keeping track of typed lines stays tiny (P95 < 0.5 ms, at most 40 lines)", () => {
  const times: number[] = [];
  for (let i = 0; i < 300; i++) {
    const at = doc.length, c = CS.of({ from: at, insert: i % 10 === 9 ? "\n" : "字" }, doc.length);
    doc = c.apply(doc);
    const t0 = performance.now(); edited = trackTyped(edited, c, doc, false); times.push(performance.now() - t0);
  }
  times.sort((a, b) => a - b);
  const p95 = times[Math.floor(times.length * 0.95)];
  console.log(`  (typed lines after a 30,000-line paste: P95 ${p95.toFixed(3)} ms a key, ${edited.size} lines kept)`);
  return [p95 < 0.5, edited.size <= 40];
  });
}

// 「笔记范围」 looking in the vault (code review 12-22): every pause read and split up to 300 notes in one go (~31 ms with
// notes of ~16,000 characters). Notes are kept ready while they do not change, and the work goes in slices.
await (async () => {
  const { findHost, forgetReady } = await import("../src/services/find-host");
  const { findParts } = await import("../src/context/find-parts");
  const g = globalThis as unknown as { window?: { setTimeout: typeof setTimeout } };
  const had = g.window, ends: number[] = [], starts: number[] = [];
  g.window = { ...(had ?? {}), setTimeout: ((f: () => void, ms?: number) => { ends.push(performance.now()); return setTimeout(() => { starts.push(performance.now()); f(); }, ms); }) as typeof setTimeout };
  const para = (i: number) => `## 第 ${i} 节\n这里写的是普通的笔记内容，记录一些想法和推导 $a_${i} + b = c$。Some plain words about coffee and tea number ${i}.\n\n`;
  const notes = Array.from({ length: 300 }, (_, k) => { let t = ""; for (let i = 0; t.length < 16000; i++) t += para(i + k); return { path: `folder/n${k}.md`, text: t + (k === 7 ? "\n## Espresso ratio\nespresso ratio grams water\n" : "") }; });
  const files = notes.map(n => ({ path: n.path, stat: { mtime: 1, size: n.text.length } }));
  const app = { vault: { getMarkdownFiles: () => files, cachedRead: async (f: { path: string }) => notes.find(n => n.path === f.path)!.text }, metadataCache: { getFileCache: () => null } };
  const find = findHost(app as never, () => []);
  const q = "espresso ratio 怎么定", here = "今天的笔记";
  const slicesOf = async () => {
    ends.length = 0; starts.length = 0;
    const t0 = performance.now(), got = await find("me.md", here, q, "vault");
    const marks = [t0, ...starts], stops = [...ends, performance.now()];
    return { got, worst: Math.max(...stops.map((e, i) => e - marks[i])), total: performance.now() - t0 };
  };
  const cold = await slicesOf();
  eq("笔记范围 search: the same passages as searching all at once", cold.got.map(p => p.key), findParts(q, here, notes, false).map(p => p.key));
  await timed("笔记范围 search: 300 notes of 16,000 characters, no slice over 8 ms (first time and again)", async () => {
    forgetReady();
    const fresh = await slicesOf(), first = await slicesOf(), again = await slicesOf();
    console.log(`  (笔记范围 search: longest slice ${fresh.worst.toFixed(1)} ms reading the notes the first time, ${first.worst.toFixed(1)} ms, then ${again.worst.toFixed(1)} ms with notes kept ready; ${fresh.total.toFixed(0)} → ${again.total.toFixed(0)} ms in all)`);
    return [fresh.worst < 8, first.worst < 8, again.worst < 8];
  });
  g.window = had;
})();

// A review of many changes, each looked at for what its numbers are said of (12-27: 22 changes took 1.8 s, 170 took 14 s)
for (const [name, end] of [["a line each", "\n"], ["all in one paragraph", ""]]) {
  const rows = Array.from({ length: 85 }, (_, i) => `第${i}组每公斤 ${i + 10} 元，粉 ${i}.5 g，水 240 mL，再搅拌 30 秒就可以喝了。`), old = rows.join(end), neu = rows.map(l => l.replace("每公斤", "每斤").replace("搅拌", "搅一搅")).join(end);
  await timed(`a review of about 170 changes, ${name}, is worked out in under 600 ms`, () => {
    const t = performance.now(), c = changesOf(old, neu).changes, took = performance.now() - t;
    console.log(`  (${c.length} changes, ${c.filter(x => x.why.length).length} to be looked at: ${took.toFixed(0)} ms)`);
    return [took < 600, c.filter(x => x.why.length).length >= 85];
  });
}
