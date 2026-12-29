// What of this note goes along with a box request (笔记范围 ▾ since user 12-22: every range sends this note, the parts
// below are kept for older records), how hard AI thinks (思考 ▾), and 发送预览 showing exactly what would be sent.
import { Text } from "@codemirror/state";
import { LIMIT, refSize, refText, scopeRange } from "../src/context/scope";
import { readWords, scopeChoices } from "../src/context/read-range";
import { boxRefLabel } from "../src/services/box-send";
import { boxSentText } from "../src/services/task-box";
import { setLang } from "../src/i18n";
import { eq } from "./harness";
import { setup, tick } from "./task-kit";

setLang("zh");
const note = "---\ntags: x\n---\nIntro line.\n\n# One\n\nFirst para of one.\nstill first.\n\n$$\na\n\nb\n$$\n\n## Sub\n\nSub para.\n\n# Two\n\nTwo para.";
const doc = Text.of(note.split("\n"));
const at = (s: string) => note.indexOf(s);
const slice = (r: { from: number; to: number } | null) => (r ? note.slice(r.from, r.to) : null);

eq("scope para: the paragraph the place is in", slice(scopeRange(doc, at("of one"), "para")), "First para of one.\nstill first.");
eq("scope para: a $$ block is one paragraph, blank line inside too", slice(scopeRange(doc, at("b\n$$"), "para")), "$$\na\n\nb\n$$");
eq("scope para: on an empty line, the paragraph above", slice(scopeRange(doc, at("First") - 1, "para")), "# One");
const one = slice(scopeRange(doc, at("of one"), "section")) ?? "";
eq("scope section: to the next heading of the same level (subsections inside, no blank tail)", [one.startsWith("# One"), one.endsWith("Sub para."), one.includes("# Two")], [true, true, false]);
eq("scope section: a subsection alone", slice(scopeRange(doc, at("Sub para"), "section")), "## Sub\n\nSub para.");
eq("scope section: no heading above → from the start of the body (properties never)", slice(scopeRange(doc, at("Intro"), "section"))?.startsWith("Intro line."), true);
eq("scope note: the whole body, without the properties", slice(scopeRange(doc, 0, "note"))?.startsWith("Intro"), true);
eq("scope none: no range; auto / folder / vault: this whole note", [scopeRange(doc, 30, "none"), ...(["auto", "folder", "vault"] as const).map(s => slice(scopeRange(doc, 30, s))?.startsWith("Intro"))], [null, true, true, true]);

const p = at("still");
const r = refText(doc, p, "para");
eq("refText para: split at the place, nothing cut", [r.before, r.after, r.cut], ["First para of one.\n", "still first.", false]);
eq("refText none: nothing goes along", refSize(refText(doc, p, "none")), 0);
const hole = { from: at("First"), to: at("First") + 5 };
const h = refText(doc, hole.to, "para", hole);
eq("refText with a selection: the selected text is left out (it is sent as such)", [h.before, h.after.startsWith(" para of one")], ["", true]);

// a long note: cut around the place on whole paragraphs, a formula never in half
const long = Array.from({ length: 400 }, (_, i) => (i === 200 ? "$$\n" + "x+".repeat(40) + "1\n$$" : `Paragraph ${i} ` + "words ".repeat(12))).join("\n\n");
const ld = Text.of(long.split("\n")), lp = long.indexOf("Paragraph 199");
const lr = refText(ld, lp, "note");
eq("refText note on a long note: cut, never over the limit", [lr.cut, refSize(lr) <= LIMIT, refSize(lr) > LIMIT / 3], [true, true, true]);
eq("refText cut: starts and ends on paragraph edges", [/^Paragraph \d+ /.test(lr.before) || lr.before.startsWith("$$"), /words $|\$\$$/.test(lr.after)], [true, true]);
eq("refText cut: the formula is whole or not there", ((lr.before + lr.after).match(/\$\$/g) ?? []).length % 2, 0);

// the words under the box
eq("笔记范围 line: the range, this note, + the passages that go (自动 never looks like 这一篇, 12-26)", [readWords("auto", 0), readWords("note", 0), readWords("auto", 2), readWords("folder", 1), readWords("vault", 0)], ["笔记范围：自动（先这一篇）", "笔记范围：这一篇", "笔记范围：自动 · 这一篇 + 2 段", "笔记范围：这个文件夹 · 这一篇 + 1 段", "笔记范围：整个笔记库 · 这一篇"]);
eq("choices: four, auto first, no 只有问题 any more", scopeChoices().map(c => c.scope), ["auto", "note", "folder", "vault"]);
eq("choices: each says what it does, the folder its name and size", scopeChoices({ folder: "咖啡笔记", inFolder: 12, inVault: 240 }).map(c => c.hint), ["先这一篇；要读别的会先问你", "只读这里，不找别的", "咖啡笔记 · 12 篇", "240 篇"]);

await (async () => {
  const k = setup();
  const e = k.editor("Head text far away.\n\n# Part\n\nMy paragraph here.\n\n", 46);
  const pos = e.doc.length;
  k.tasks.sendAt(e.view, pos, "what is this", false, undefined, undefined, {});
  await tick();
  eq("box quick, auto: this note goes along (user 12-22: no more 只有问题)", [k.sent[0]?.prompt.includes("My paragraph here."), k.sent[0]?.prompt.includes("Head text far away")], [true, true]);
  eq("box quick: thinks lightly by default", k.sent[0]?.how.effort, "low");
  k.tasks.sendAt(e.view, 0, "x", true, undefined, undefined, { ref: "note" });
  await tick();
  eq("box deep: thinks hard by default", k.sent[1]?.how.effort, "high");
})();

await (async () => {
  const k = setup();
  const e = k.editor("Some text.\n\n", 12);
  k.tasks.sendAt(e.view, 12, "quick but think", false, undefined, undefined, { think: "high" });
  k.tasks.sendAt(e.view, 0, "deep but fast", true, undefined, undefined, { think: "low" });
  await tick();
  eq("思考 ▾: 快 on a question wins; a ;; request stays quick whatever is on it (0.5.3)", [k.sent[0]?.how.effort, k.sent[1]?.how.effort], ["low", "low"]);
})();

await (async () => {
  const k = setup();
  const e = k.editor("Para one.\n\nPara two here.\n\n", 27);
  const found = [{ key: "a.md#H", path: "a.md", name: "a", heading: "H", text: "Found text 42.", snippet: "Found text 42.", terms: ["found"] }];
  const shown = boxSentText(k.tasks, e.view.state, 27, "explain", true, undefined, { ref: "vault", found });
  k.tasks.sendAt(e.view, 27, "explain", true, undefined, undefined, { ref: "vault", found });
  await tick();
  eq("发送预览 = exactly the text that is sent, found passages in it", [typeof shown === "object" && shown.prompt === k.sent[0]?.prompt, k.sent[0]?.prompt.includes('<passage note="a" heading="H">\nFound text 42.')], [true, true]);
  eq("…and the task says what it read (for 「读了：…」)", k.tasks.board.list()[0]?.read, [{ path: "a.md", name: "a", heading: "H" }]);
  k.s.aiOffPaths = ["*"];
  eq("查看发送内容 where AI is off: the reason, nothing shown", boxSentText(k.tasks, e.view.state, 27, "explain", true), "AI_OFF");
})();

await (async () => {
  const k = setup();
  const e = k.editor("# Limits\n\n## Squeeze\n\nPara one here.\n\n", 34);
  const st = e.view.state, at = e.doc.length;
  const h = { settings: k.s, noteOf: () => "Limits.md", aiAskOn: () => true }, sel = { from: at - 8, to: at };
  const lines = boxRefLabel(h, st, at, "auto", sel, 2).split("\n");
  eq("label: what it reads, then this note's size and the selected text on hover", [lines[0], /^这一篇 \d+ 字，另有选中的 8 字$/.test(lines[1] ?? "")], ["笔记范围：自动 · 这一篇 + 2 段", true]);
  const sent = boxSentText(k.tasks, st, at, "why", true, undefined, { ref: "note" });
  eq("这一篇: the heading it is under and the text go along", typeof sent === "object" && [sent.prompt.includes("Squeeze"), sent.prompt.includes("Para one")], [true, true]);
})();
