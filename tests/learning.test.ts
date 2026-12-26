// Learning: habits ranking, notes learner, vault index, Chinese phrases, formula guesses from notes.
// Run with: npm test
import { eq } from "./harness";
import { suggest } from "../src/core";
import { Habits, emptyHabits, contextKey } from "../src/learning/habits";
import { Learner } from "../src/learning/learner";
import { VaultIndex } from "../src/learning/vault-index";
import { LearningService } from "../src/services/learning-service";
import { migrateSettings } from "../src/settings/settings";

const h = new Habits(emptyHabits());
const key = contextKey("$\\s");
const order = () => h.rank(suggest("$\\s", "$\\s", ""), key, {}).map(s => s.label)[0];
eq("habit default", order(), "\\sqrt");
h.pick(key, "cmd:sum");
eq("habit after picking sum", order(), "\\sum");
h.skip("cmd:sqrt", 3); h.skip("cmd:sqrt", 3);
eq("mute after 3 Esc", h.skip("cmd:sqrt", 3), true);
const L = new Learner();
L.addNote("---\ntags: [motor, control]\n---\nWe define $L = \\frac{1}{N}\\sum_{i=1}^{N} y_i$. electromagnetic #power/grid");
eq("learned formula", L.math("x = \\frac{1}{N}", 0)[0]?.insert, "\\sum_{i=1}^{N} y_i");
eq("learned word", L.word("the elec", 0)[0]?.insert, "tromagnetic");
eq("learned tag", L.tag("mo", 0)[0]?.insert, "tor");

// Turning "Learn from my notes" off while the vault is being read: nothing may come back
{
  let on = true;
  const notes: Record<string, string> = { "a.md": "#alpha tag", "b.md": "#beta tag", "c.md": "#gamma tag" };
  let release: () => void = () => {};
  const gate = new Promise<void>(r => (release = r));
  const idx = new VaultIndex({
    list: () => Object.keys(notes),
    read: async p => { if (p === "b.md") await gate; return notes[p]; },
    enabled: () => on,
  });
  const scan = idx.rebuild();
  await new Promise(r => setTimeout(r, 0));
  on = false; idx.stop();               // switched off mid-scan
  release(); await scan;
  eq("learning off mid-scan: no tags left", [idx.learner.tag("a", 0).length, idx.learner.tag("b", 0).length, idx.learner.tag("g", 0).length], [0, 0, 0]);
  const late = idx.update("a.md"); await late;
  eq("learning off: edits are not learned", idx.learner.tag("al", 0).length, 0);
  on = true; await idx.rebuild();
  eq("learning on again: tags back", idx.learner.tag("ga", 0)[0]?.insert, "mma");
  // an edit read that was running when learning was switched off
  let release2: () => void = () => {};
  const gate2 = new Promise<void>(r => (release2 = r));
  notes["d.md"] = "#delta tag";
  const idx2 = new VaultIndex({ list: () => [], read: async p => { await gate2; return notes[p]; }, enabled: () => on });
  const up = idx2.update("d.md");
  idx2.stop(); on = false; release2(); await up;
  eq("learning off mid-edit: not learned", idx2.learner.tag("de", 0).length, 0);
  // the plugin turned off during a full read: what is read after that is dropped (0.4.2: stop() missed the index)
  let release3: () => void = () => {};
  const gate3 = new Promise<void>(r => (release3 = r));
  const ls = new LearningService({ list: () => ["e.md"], read: async () => { await gate3; return "#epsilon tag"; }, enabled: () => true }, () => migrateSettings(null), () => {});
  const full = ls.index.rebuild();
  ls.stop(); release3(); await full;
  eq("plugin off mid-read: nothing learned", ls.learner.tag("ep", 0).length, 0);
}

{
  const P = new Learner();
  P.setNote("a.md", "今天调试读书笔记系统。读书笔记要先测电流。");
  P.setNote("b.md", "读书笔记的参数。读书转速很高。");
  eq("Chinese phrase from notes", P.phrase("我们的读书", 0)[0]?.insert, "笔记");
  eq("phrase seen once: no guess", P.phrase("测电流", 0).length, 0);
  P.removeNote("a.md"); P.removeNote("b.md");
  eq("phrase gone with its notes", P.phrase("读书", 0).length, 0);
}
// A tie never decides by the order the notes were read in (0.5.0, from a user review)
{
  const notes: [string, string][] = [["a.md", "读书笔记"], ["b.md", "读书笔记"], ["c.md", "读书参数"], ["d.md", "读书参数"]];
  for (const order of [notes, [...notes].reverse(), [notes[0], notes[2], notes[1], notes[3]]]) {
    const L = new Learner();
    for (const [p, text] of order) L.setNote(p, text);
    eq("phrase tie: quiet after 接下来设计读书 (" + order[0][0] + " first)", L.phrase("接下来设计读书", 0).length, 0);
    eq("phrase tie: quiet after 请测量读书 (" + order[0][0] + " first)", L.phrase("请测量读书", 0).length, 0);
  }
  const L = new Learner();
  for (const [p, text] of notes) L.setNote(p, text);
  L.setNote("e.md", "读书参数");
  eq("phrase: a clear winner shows again", L.phrase("请测量读书", 0)[0]?.insert, "参数");
  const S = new Learner();
  S.setNote("a.md", "读书笔记器"); S.setNote("b.md", "读书笔记系");
  eq("phrase: stops where the two ways split, keeps the sure part", S.phrase("读书", 0)[0]?.insert, "笔记");
}
{
  const L2 = new Learner();
  L2.addNote("由电磁转矩公式可得 $T_e = \\frac{3}{2} p \\psi_f i_q$");
  L2.addNote("电磁转矩表达式 $T_e = \\frac{3}{2} p \\psi_f i_q$ 成立");
  eq("learned guess from similar text", L2.guess("所以电磁转矩")[0]?.tex, "T_e = \\frac{3}{2} p \\psi_f i_q");
  eq("no learned guess from unrelated text", L2.guess("今天天气").length, 0);
}

// Stronger habits: folders, what comes next, your own versions, fading, notation
import { applyStyle, detectStyle, styleMarks, styleSummary } from "../src/learning/style";
import { isOwnVersion } from "../src/learning/habits";
import { labelOf, readHabits } from "../src/ui/habits-modal";
{
  const items = () => suggest("$\\s", "$\\s", "");
  const hk = contextKey("$\\s");
  const H = new Habits(emptyHabits());
  const t0 = 1_800_000_000_000;
  H.pick("other", "cmd:sum", "物理", t0);
  eq("habit: picked in this folder comes first there", H.rank(items(), hk, {}, undefined, "物理", t0 + 1000)[0].label, "\\sum");
  H.pick("other", "cmd:sigma", "数学", t0);
  eq("habit: each folder has its own favourite", [H.rank(items(), hk, {}, undefined, "物理", t0 + 1000)[0].label, H.rank(items(), hk, {}, undefined, "数学", t0 + 1000)[0].label], ["\\sum", "\\sigma"]);

  const S = new Habits(emptyHabits());
  S.pick("a", "cmd:frac", "", t0); S.pick("b", "cmd:sigma", "", t0 + 5000);
  S.pick("a", "cmd:frac", "", t0 + 60_000);
  eq("habit: what usually comes next is first", S.rank(items(), hk, {}, undefined, "", t0 + 61_000)[0].label, "\\sigma");
  eq("habit: next-item remembered", S.d.seq["cmd:frac"]?.["cmd:sigma"], 1);

  const F = new Habits(emptyHabits());
  F.pick(hk, "cmd:sum", "", t0);
  eq("habit: fades when unused", [F.weight("cmd:sum", t0).toFixed(2), F.weight("cmd:sum", t0 + 45 * 86_400_000).toFixed(2)], ["1.00", "0.50"]);
  F.prune(t0 + 400 * 86_400_000);
  eq("habit: forgotten after about 9 months unused", Object.keys(F.d.picks).length, 0);

  const E = new Habits(emptyHabits());
  eq("own version: small change is learned", E.learnEdit("\\frac{1}{2}mv^2", "\\frac{1}{2} m v^{2}"), true);
  eq("own version: next time it comes your way", E.applyEdits([{ id: "learned-math", from: 0, pos: 0, insert: "\\frac{1}{2}mv^2", replace: false, hint: "", math: true }])[0].insert, "\\frac{1}{2} m v^{2}");
  eq("own version: a different formula is not a version", isOwnVersion("E = mc^2", "\\int_0^1 f(x)\\,dx + \\sum_i a_i b_i"), false);
}
{
  const marks = new Map<string, number>();
  for (const f of ["\\dfrac{a}{b}", "\\dfrac{1}{2}", "\\dfrac{x}{y} + \\int f\\,\\mathrm{d}x", "\\int g \\mathrm{d}t", "\\int h \\mathrm{d}s"])
    for (const [k, n] of Object.entries(styleMarks(f))) marks.set(k, (marks.get(k) ?? 0) + n);
  const st = detectStyle(marks);
  eq("notation: \\dfrac and \\mathrm{d} noticed", [st.includes("dfrac"), st.includes("rmd"), st.includes("boldsymbol")], [true, true, false]);
  eq("notation: suggestions written your way", applyStyle("\\frac{1}{2}\\int_0^1 x\\, dx", st), "\\dfrac{1}{2}\\int_0^1 x\\, \\mathrm{d}x");
  eq("notation: needs a clear preference", detectStyle({ "\\dfrac": 2, "\\frac": 2 }), []);
  eq("notation: note for the AI", styleSummary(["dfrac"]).includes("\\dfrac"), true);
  const N = new Learner();
  N.addNote("$\\dfrac{a}{b}$ $\\dfrac{c}{d}$ $\\dfrac{e}{f}$ and $\\frac{x}{y}$");
  eq("notation from notes", N.style(), ["dfrac"]);
}
eq("habits page: readable names", [labelOf("cmd:frac"), labelOf("intent:table"), labelOf("ol")], ["\\frac", "table", "ol"]);
eq("habits page: import only TeX Lantern exports", [readHabits("{}"), readHabits("not json"), readHabits('{"texLanternHabits":1,"words":{"grid":"table"}}')?.words.grid], [null, null, "table"]);

// A note deleted (or renamed) while it was being read does not come back (review P2)
{
  const notes: Record<string, string> = { "a.md": "tags: #gone", "b.md": "#kept" };
  let release!: () => void;
  const gate = new Promise<void>(r => { release = r; });
  const idx = new VaultIndex({ list: () => Object.keys(notes), read: async p => { if (p === "a.md") await gate; return notes[p]; }, enabled: () => true });
  const up = idx.update("a.md");          // read of a.md starts
  void idx.remove("a.md"); delete notes["a.md"]; // the user deletes a.md
  release(); await up;                    // the old read finishes after the delete
  eq("deleted note is not indexed again", [idx.learner.has("a.md"), idx.learner.tag("go", 0).length], [false, 0]);
  let release2!: () => void;
  const gate2 = new Promise<void>(r => { release2 = r; });
  notes["c.md"] = "#old";
  const idx2 = new VaultIndex({ list: () => ["c.md"], read: async p => { if (p === "c.md") await gate2; return notes[p] ?? ""; }, enabled: () => true });
  const scan = idx2.rebuild();
  await new Promise(r => setTimeout(r, 0));
  void idx2.rename("c.md", "d.md");       // renamed while the full read was on it
  release2(); await scan;
  eq("renamed note: no copy under the old name", idx2.learner.has("c.md"), false);
}

// Nothing learned grows without end (user question 0.4.3): words, Esc counts, muted hints, last-used times, and counts
// for tags / property names from notes all have a cap; the strongest / newest stay.
{
  const d = emptyHabits();
  for (let i = 0; i < 400; i++) d.words["词" + i] = "table";
  for (let i = 0; i < 700; i++) d.skips["prop-tag:t" + i] = i;
  for (let i = 0; i < 400; i++) d.muted.push("m" + i);
  for (let i = 0; i < 2000; i++) d.last["id" + i] = i;
  new Habits(d).prune(2000);
  eq("caps: words, skips, muted, last", [Object.keys(d.words).length, Object.keys(d.skips).length, d.muted.length, Object.keys(d.last).length], [300, 500, 300, 1500]);
  eq("caps: the newest word, the most skipped, the latest muted, the most recent use stay", [!!d.words["词399"], d.skips["prop-tag:t699"], d.muted[299], d.last["id1999"]], [true, 699, "m399", 1999]);
  const learned: Record<string, number> = { "accepted-any": 3 };
  for (let i = 0; i < 900; i++) learned["seen:prop-tag:标签" + i] = i;
  const s = migrateSettings({ learned });
  eq("caps: counts for tags from notes kept to 500, the rest of learned untouched", [Object.keys(s.learned).filter(k => k.includes("prop-")).length, s.learned["accepted-any"], s.learned["seen:prop-tag:标签899"]], [500, 3, 899]);
}

// A formula taken in one note, then another note opened in the same editor: the watch ends quietly (an error here
// stopped the typing watcher of that editor, and with it the gray text of a phone; iPhone test 12-23)
{
  const { EditorState } = await import("@codemirror/state");
  const ls = new LearningService({ list: () => [], read: async () => "", enabled: () => true }, () => migrateSettings(null), () => {});
  const view = { state: EditorState.create({ doc: "x".repeat(80) }) } as unknown as Parameters<typeof ls.watchEdit>[0];
  ls.watchEdit(view, 20, 70, "x".repeat(50));
  const tr = EditorState.create({ doc: "短" }).update({ changes: { from: 1, insert: "字" }, selection: { anchor: 2 } });
  (view as { state: unknown }).state = tr.state;
  let said = "fine";
  try { ls.trackEdit(view, tr.changes); ls.trackEdit(view, null); } catch (e) { said = String(e); }
  eq("another note in the same editor: the watched formula is let go, no error", said, "fine");
}
