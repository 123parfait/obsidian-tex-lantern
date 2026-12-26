// Pictures side by side (src/extras/image-rows): which lines are rows, what a move writes, where the reading view splits.
import { Text } from "@codemirror/state";
import { eq, fast } from "./harness";
import { type At, type Goal, canMove, equalWidths, findRows, moveEdits, picLineAbove, picsOf, rowOf, rowText, withWidth } from "../src/extras/image-rows/rows";
import { migrateSettings } from "../src/settings/settings";

const links = (l: string) => picsOf(l)?.map(p => [p.link, p.width]) ?? null;
eq("rows: embeds and links with widths", links("![[a.png|345]]  ![x|200](b%20c.jpg)"), [["a.png", 345], ["b c.jpg", 200]]);
eq("rows: caption before the width", links("![[f/a.png|A caption|300]] ![[b.webp]]"), [["f/a.png", 300], ["b.webp", null]]);
eq("rows: a link in <>, a title, brackets in the name", links('![](<a b.png>) ![t](c(1).png "hi") ![300x200](d.png)'), [["a b.png", null], ["c(1).png", null], ["d.png", 300]]);
eq("rows: web pictures yes, players no", [links("![](https://e.org/i?x=1)"), links("![](https://youtu.be/abc)")], [[["https://e.org/i?x=1", null]], null]);
eq("rows: words, notes, code, lists are not pictures only", ["a ![[a.png]]", "![[note]]", "![[a.png]] b", "    ![[a.png]]", "- ![[a.png]]", "", "![[a.pdf]]"].map(picsOf), [null, null, null, null, null, null, null]);
eq("rows: 2 to 4, not icons", [rowOf("![[a.png]]"), rowOf("![[a.png|20]] ![[b.png|20]]"), rowOf(Array(5).fill("![[a.png]]").join(" ")), rowOf("![[a.png|20]] ![[b.png]]")?.length], [null, null, null, 2]);

eq("width: set, change, take away", [withWidth("![[a.png]]", 300), withWidth("![[a.png|cap|20x10]]", 300.4), withWidth("![[a.png|cap|20]]", null), withWidth("![[a.png|20]]", null)], ["![[a.png|300]]", "![[a.png|cap|300]]", "![[a.png|cap]]", "![[a.png]]"]);
eq("width: links", [withWidth("![](a.png)", 300), withWidth("![x|9](a.png)", 300), withWidth("![300](a.png)", null), withWidth("![x](a.png \"t\")", 5)], ["![|300](a.png)", "![x|300](a.png)", "![](a.png)", "![x|5](a.png \"t\")"]);
eq("width: a link's number is read back", links(withWidth("![](a.png)", 300)), [["a.png", 300]]);
eq("equal heights", [equalWidths([1, 1], 690), equalWidths([2, 1], 600), equalWidths([1, null], 600), equalWidths([1, 1], 50)], [[345, 345], [400, 200], null, null]);

const doc = (s: string) => Text.of(s.split("\n"));
const apply = (s: string, from: At, to: Goal, w: number[] | null = null) => {
  const edits = moveEdits(doc(s), from, to, () => w);
  if (!edits) return null;
  let out = "", at = 0;
  for (const e of edits) { if (e.from < at) return "OVERLAP"; out += s.slice(at, e.from) + e.insert; at = e.to; }
  return out + s.slice(at);
};
const A = "![[a.png]]", B = "![[b.png]]", C = "![[c.png]]", D = "![[d.png]]";
eq("move: the picture below goes to the right", apply(`x\n${A}\n${B}\ny`, { line: 3, index: 0 }, { line: 2, index: 1 }, [345, 345]), "x\n![[a.png|345]] ![[b.png|345]]\ny");
eq("move: to the left, over an empty line, one empty line left", apply(`${A}\n\n${B}\n\ny`, { line: 3, index: 0 }, { line: 1, index: 0 }), `${B} ${A}\n\ny`);
eq("move: the picture above goes down", apply(`x\n\n${A}\n\n${B}`, { line: 3, index: 0 }, { line: 5, index: 1 }), `x\n\n${B} ${A}`);
eq("move: at the end of the note", apply(`${A}\n\n${B}`, { line: 3, index: 0 }, { line: 1, index: 1 }), `${A} ${B}`);
eq("move: the text around the old place stays apart", apply(`${A}\n\nx\n${B}\ny`, { line: 4, index: 0 }, { line: 1, index: 1 }), `${A} ${B}\n\nx\ny`);
eq("move: inside a row, the widths go along", apply("![[a.png|400]] ![[b.png|200]] ![[c.png|90]]", { line: 1, index: 0 }, { line: 1, index: 3 }), "![[b.png|200]] ![[c.png|90]] ![[a.png|400]]");
eq("move: from one row to another", apply(`${A} ${B}\n\n${C} ${D}`, { line: 1, index: 1 }, { line: 3, index: 1 }), `${A}\n\n${C} ${B} ${D}`);
eq("move: out of a row, below", apply(`x\n\n![[a.png|3]] ![[b.png|3]]\n\ny`, { line: 3, index: 1 }, { line: 3, side: "below" }), `x\n\n${A}\n\n${B}\n\ny`);
eq("move: a line of its own above text-bound pictures", apply(`x\n${A}\ny\n\n${B} ${C}`, { line: 5, index: 0 }, { line: 2, side: "above" }), `x\n\n${B}\n\n${A}\ny\n\n${C}`);
eq("move: single ones change places", apply(`${A}\n\n${B}`, { line: 3, index: 0 }, { line: 1, side: "above" }), `${B}\n\n${A}`);
const full = [A, B, C, D].join(" ");
eq("move: not next to itself, not into a full row, not onto text", [
  canMove(doc(`${A} ${B}`), { line: 1, index: 0 }, { line: 1, index: 1 }), canMove(doc(A), { line: 1, index: 0 }, { line: 1, side: "below" }),
  canMove(doc(`${full}\n${A}`), { line: 2, index: 0 }, { line: 1, index: 0 }), canMove(doc(`text\n${A}`), { line: 2, index: 0 }, { line: 1, index: 0 }), canMove(doc(`${full}\n${A}`), { line: 2, index: 0 }, { line: 1, side: "above" }),
], [false, false, false, false, true]);

// Every move on made-up notes: no picture is lost or doubled, no text is touched
{
  let bad = "", moves = 0, seed = 7;
  const rnd = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
  const names = (s: string) => (s.match(/!\[\[\w+\.png/g) ?? []).sort().join();
  const words = (s: string) => s.replace(/!\[\[[^\]]*\]\]/g, "").split("\n").map(x => x.trim()).filter(Boolean).join("|");
  for (let k = 0; k < 400 && !bad; k++) {
    let id = 0;
    const note = Array.from({ length: 2 + rnd(6) }, () => [() => "", () => "t" + ++id, () => Array.from({ length: 1 + rnd(4) }, () => `![[p${++id}.png]]`).join(" ")][rnd(3)]()).join("\n");
    const d = doc(note), at: At[] = [], goals: Goal[] = [];
    for (let n = 1; n <= d.lines; n++) { const p = picsOf(d.line(n).text); if (!p) continue; p.forEach((_, index) => at.push({ line: n, index })); for (let i = 0; i <= p.length; i++) goals.push({ line: n, index: i }); goals.push({ line: n, side: "above" }, { line: n, side: "below" }); }
    for (const f of at) for (const g of goals) {
      if (!canMove(d, f, g)) continue;
      moves++;
      const r = apply(note, f, g);
      if (r === null || r === "OVERLAP" || names(r) !== names(note) || words(r) !== words(note)) bad = JSON.stringify({ note, f, g, r });
    }
  }
  eq("move: every move keeps every picture and all text", [bad, moves > 2000], ["", true]);
}

const at = (s: string) => findRows(s.split("\n")).map(r => r.line);
const R = `${A} ${B}`;
eq("find: rows, not in code, formulas, comments, properties", at(["---", R, "---", R, "```", R, "```", "~~~md", R, "```", "~~~", R, "$$", R, "$$", "%%", R, "%%", "$$x$$", R, "<!-- a", R, "-->", R].join("\n")), [4, 12, 20, 24]);
eq("find: code that is never closed", at(`\`\`\`\n${R}`), []);
eq("find: ``` inside a line is not a block", at(`\`\`\`x\`\`\`\n${R}`), [2]);
eq("above: over empty lines only", [picLineAbove(doc(`${A}\n\n`), 3), picLineAbove(doc(`${A}\nx\n`), 3), picLineAbove(doc(""), 1)], [1, 0, 0]);
eq("text: a row without numbers", rowText(["![[a.png|3]]", "![[b.png]]"], null), R);
eq("setting: on unless switched off", [migrateSettings({}).imageRows, migrateSettings({ imageRows: false }).imageRows], [true, false]);

{ // a long note is read quickly
  const lines = Array.from({ length: 30000 }, (_, i) => (i % 50 ? "Some words in a line of a long note, nothing special." : R));
  const t = performance.now(); const n = findRows(lines).length;
  eq("find: 30,000 lines", n, 600);
  fast("find: 30,000 lines in < 60 ms", performance.now() - t < 60);
}
