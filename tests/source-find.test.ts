// 0.5.3: where a sentence an answer rests on stands today. Said as it is, never guessed; a note where AI is off is
// never read; nothing is read again while a note did not change.
import { eq } from "./harness";
import { anchorOf } from "../src/core/anchor";
import { oneLine } from "../src/core/one-line";
import type { Source } from "../src/core/source";
import { type PlaceHost, SourceFinder, whereNow } from "../src/services/source-find";

const NOTE = "## 三月\n\n手冲**三次**，萃取率 19.8%、20.1%、20.4%。\n\n水温 92 °C。\n\n## 四月\n\n水温 92 °C。\n", Q = "手冲**三次**，萃取率 19.8%、20.1%、20.4%。";
const src = (quote: string, more: Partial<Source> = {}): Source => ({ id: 1, kind: "note", path: "手冲.md", name: "手冲", heading: "三月", quote, check: "same", ...more });
const withPlace = (doc: string, quote: string, from = doc.indexOf(quote), heads = ["三月"]) => src(quote, { anchor: anchorOf(doc, from, from + quote.length, heads) });
const texts = (doc: string, s: Source) => { const n = whereNow(doc, s); return [n.is, ...(n.at ?? []).map(([a, b]) => doc.slice(a, b))]; };

const s = withPlace(NOTE, Q);
eq("as it was: there", texts(NOTE, s), ["same", Q]);
eq("text added above: still there", texts("前言。\n\n" + NOTE, s), ["same", Q]);
eq("Windows line ends: still there", whereNow(NOTE.replace(/\n/g, "\r\n"), s).is, "same");
eq("one number changed: changed", texts(NOTE.replace("20.1", "20.2"), s), ["changed"]);
eq("only its marks changed: the same sentence", texts(NOTE.replace("**三次**", "三次"), s), ["same", Q.replace(/\*\*|。$/g, "")]);
eq("no place was kept (it stood twice): both, said so", [whereNow(NOTE, src("水温 92 °C。")).is, whereNow(NOTE, src("水温 92 °C。")).at?.length], ["many", 2]);
const second = withPlace(NOTE, "水温 92 °C。", NOTE.lastIndexOf("水温"), ["四月"]);
eq("twice, but it is known which: that one", whereNow(NOTE, second).at, [[NOTE.lastIndexOf("水温"), NOTE.lastIndexOf("水温") + 9]]);
eq("twice, and what stood around it is gone: not guessed", whereNow("水温 92 °C。\n\n改了\n\n水温 92 °C。", second).is, "many");
{
  // a word broken at the end of a line of a PDF (user 12-29: called changed, and nothing had changed)
  const page = "The stain-\nless cup has an air-\ngap; the air-gap keeps it warm.\nNew line.", said = oneLine(page.slice(0, page.indexOf("New")), page);
  eq("as one line: the word put together, a hyphen of its own kept", said, "The stainless cup has an air-gap; the air-gap keeps it warm.");
  eq("…found again, also as it was kept before, with a space", [said, "The stain- less cup has an air- gap; the air-gap keeps it warm.", "The stain- less mug has an air- gap;"].map(q => whereNow(page, src(q)).is), ["same", "same", "changed"]);
}
eq("the same words left once: that is it", whereNow("别的。\n\n水温 92 °C。\n", second).is, "same");

await (async () => {
  const notes = new Map([["手冲.md", NOTE]]), reads: string[] = [], shown: unknown[] = [], off: string[] = [];
  let stamp = 1;
  const host: PlaceHost = { settings: () => ({ aiOffPaths: off }), readNote: async p => { reads.push(p); return notes.get(p) ?? null; }, noteStamp: p => (notes.has(p) ? stamp : null), showPlace: (p, to) => { shown.push([p, to]); } };
  const f = new SourceFinder(host), a = withPlace(NOTE, Q), b = src("水温 92 °C。");
  eq("not looked at yet: not known", f.now(a), undefined);
  eq("looked up: the note is read once for both", [await f.look([a, b]), f.now(a)?.is, f.now(b)?.is, reads.length], [true, "same", "many", 1]);
  eq("nothing changed: not read again", [await f.look([a, b]), reads.length], [false, 1]);
  stamp++; notes.set("手冲.md", NOTE.replace("20.4", "20.9"));
  eq("the note changed: not known, then read again", [f.now(a), await f.look([a]), f.now(a)?.is, reads.length], [undefined, true, "changed", 2]);
  await f.open(a);
  eq("changed: goes to the heading and says so", shown.pop(), ["手冲.md", { heading: "三月", say: "changed" }]);
  stamp++; notes.set("手冲.md", NOTE);
  await f.open(a);
  eq("there: goes to the sentence", shown.pop(), ["手冲.md", { at: [[NOTE.indexOf(Q), NOTE.indexOf(Q) + Q.length]], heading: "三月" }]);
  off.push("手冲.md");
  eq("AI is off there now: not read, not shown", [f.now(a)?.is, await f.look([a]), reads.length], ["off", false, 4]);
  await f.open(a);
  eq("AI is off there: opens at the heading, nothing read", [shown.pop(), reads.length], [["手冲.md", { heading: "三月" }], 4]);
  off.length = 0; notes.delete("手冲.md");
  eq("the note is gone", f.now(a)?.is, "gone");
  await f.open(a);
  eq("gone: said, nothing opens as if it were there", shown.pop(), ["手冲.md", { heading: "三月", say: "gone" }]);
  const n = shown.length;
  for (const x of [src("x", { kind: "pdf" }), src("x", { kind: "web" }), src("x", { root: "r1" }), src("", { kind: "image", path: "" })]) { await f.open(x); eq(`${x.kind}${x.root ?? ""}: nothing to look in here, nothing happens`, [f.now(x)?.is, shown.length], ["other", n]); }
  let calls = 0, on = true;
  f.watch(() => { calls++; return on; }); f.again(); on = false; f.again(); f.again();
  eq("rows on screen look again each time a note may have changed, until they are gone", calls, 2);
  notes.set("手冲.md", NOTE);
  eq("a record of before 0.5.3: only the note and its heading", f.now(src(""))?.is, "place");
})();
{
  const { mended } = await import("../src/core/one-line"), { accented } = await import("../src/papers/pdf-text");
  eq("a page as AI reads it: the word is whole, the lines stay", mended("The stain-\nless cup\nhas an air-\ngap; an air-gap."), "The stainless\ncup\nhas an air-gap;\nan air-gap.");
  eq("three dots of a print are one sign, a dot at the end stays", oneLine("5 . . . 20 mm. New"), "5 … 20 mm. New");
  eq("a name kept with its accent beside the letter", [accented("´Swierk"), accented("M¨uller"), accented("Smith")], ["Świerk", "Müller", "Smith"]);
}
