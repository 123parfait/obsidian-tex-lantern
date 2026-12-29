// 0.5.5 整理成表格: a folder is counted right, one content is read once, what may be the same work is told and never put
// together, and reading stops where the AI itself is the trouble while one bad document does not hold up the others.
import { eq } from "./harness";
import { type Seen, cardTakes, maybeSame, roughly, sortOut, workOf } from "../src/papers/many";
import type { Draft } from "../src/papers/card";
import { nothing } from "../src/papers/check";

const pdf = (path: string, id: string, is: Seen["is"] = "text"): Seen => ({ path, id, is, tokens: 100 });
{
  const all = [pdf("a (1).pdf", "A"), pdf("a.pdf", "A"), pdf("b.pdf", "B"), pdf("c.pdf", "C"), pdf("d.pdf", "D"), pdf("e.pdf", "E"), pdf("f.pdf", "F"), pdf("s.pdf", "S", "scan"), pdf("l.pdf", "", "password"), pdf("m.pdf", "", "broken"), pdf("x/o.pdf", "", "off")];
  const c = sortOut(all, { card: s => (s.id === "B" ? "same" : s.id === "C" ? "changed" : null), waiting: id => id === "D", no: id => id === "E" }), p = (l: { path: string }[]) => l.map(x => x.path);
  eq("each one in one place, the total is all of them", [c.total, p(c.had), p(c.changed), p(c.waiting), p(c.no), p(c.scans), p(c.locked), p(c.off), p(c.todo)], [11, ["b.pdf"], ["c.pdf"], ["d.pdf"], ["e.pdf"], ["s.pdf"], ["l.pdf", "m.pdf"], ["x/o.pdf"], ["a.pdf", "f.pdf"]]);
  eq("the same content: the shortest name counts", c.copies, [{ path: "a (1).pdf", of: "a.pdf" }]);
}
{
  const d = (o: Partial<Draft>): Draft => ({ path: "x.pdf", link: "x.pdf", doi: "", id: "1", count: 3, read: [1], ...nothing(), topic: "", title: "Lids and heat loss", author: "Jane A. Smith", year: "2021", ...o });
  const have = [{ name: "Smith 2019 Lids and heat loss", doi: "10.1/A" }, { name: "Chen 2019 Cups", doi: "" }];
  eq("the same title and first author, another year or number", [maybeSame(workOf(d({})), have)?.name, maybeSame({ name: "Chen 2021 Cups 2", doi: "" }, have)?.name], [have[0].name, have[1].name]);
  eq("the same DOI, whatever its letters", maybeSame({ name: "Other", doi: "10.1/a" }, have)?.name, have[0].name);
  eq("another author or title is another work; without an author nothing is guessed", [maybeSame(workOf(d({ author: "Bo Chen" })), have), maybeSame(workOf(d({ title: "Lids and heat loss of cups" })), have), maybeSame(workOf(d({ author: "" })), [{ name: "Lids and heat loss", doi: "" }])], [null, null, null]);
}
eq("what a card takes: its pages and the answer; nothing to read, nothing", [cardTakes([{ n: 1, text: "a".repeat(24000) }]), cardTakes([{ n: 1, text: "水".repeat(10000) }]), cardTakes([])], [24000, 24000, 0]);
eq("about how many tokens", [roughly(1304000, true), roughly(1304000, false), roughly(31000, true), roughly(3140, true), roughly(420, true)], ["130 万", "1.3M", "3.1 万", "3100", "500"]);

// ---- the reading itself, with a stand-in for the documents and the AI
import { TFile, type App } from "obsidian";
import { type Doc, vaultDoc } from "../src/services/pdf-docs";
import { type Batch, ManyPapers } from "../src/services/papers-many";
import type { Papers, Result } from "../src/services/papers";
const file = (path: string) => Object.assign(new TFile(), { path, name: path.split("/").pop()!, basename: path, extension: path.split(".").pop(), stat: { size: 1, mtime: 1, ctime: 1 } });
const world = (n: number) => {
  const files = Array.from({ length: n }, (_, i) => file(`f/${i + 1}.pdf`)), cards = new Map<string, unknown>(), asked: string[] = [], opened: string[] = [], w = { asked, opened, cards, fail: (_: string): string => "", files };
  const app = { vault: { getFiles: () => w.files, getAbstractFileByPath: (p: string) => w.files.find(f => f.path === p) ?? (cards.has(p) ? file(p) : null) } } as unknown as App;
  const papers = {
    open: async (f: Doc) => { opened.push(f.path); return { count: 1, id: "id-" + f.path, info: [], page: async () => "This is a page with enough letters on it to be read by someone.", close: () => {} }; },
    parts: async () => ({ send: [{ n: 1, text: "This is a page with enough letters on it." }], pages: [], whole: true, none: [] }),
    read: async (f: Doc): Promise<Result> => { asked.push(f.path); await new Promise(r => setTimeout(r, 1)); const why = w.fail(f.path); if (why) throw new Error(why); return { path: f.path, link: f.path, doi: "", id: "id-" + f.path, count: 1, read: [1], ...nothing(), finding: { say: "x", quotes: [] }, newTopic: false, all: true }; },
    index: () => ({ ids: new Map(), paths: new Map() }), works: () => [], link: (p: Doc) => p.path,
    save: async (r: Result) => { const p = `cards/${r.id}.md`; if (cards.has(p)) throw new Error("twice"); cards.set(p, r); return file(p); },
  } as unknown as Papers;
  const folder: Batch = { key: "f", name: "f", docs: () => w.files.map(f => vaultDoc(app, f)) };
  return { ...w, w, folder, many: new ManyPapers(app, papers, { aiOffPaths: () => [], used: () => asked.length * 700 }) };
};
const run = (stopAt = 1e9) => { let stop = () => {}; return { stopped: () => false, step: (done: number) => { if (done >= stopAt) stop(); }, onStop: (f: () => void) => { stop = f; } }; };
await (async () => {
  const { many, w, folder } = world(12), c = (await many.count(folder, () => {}, () => false))!;
  eq("counted, nobody asked", [c.todo.length, w.asked.length, many.tokens(c.todo) > 0], [12, 0, true]);
  await many.count(folder, () => {}, () => false);
  eq("looked at once: not opened again", w.opened.length, 12);
  const went = await many.read(folder, c.todo, run(5)), left = many.again(folder);
  eq("stopped: what was read is kept, the rest is still to read", [went.read >= 5 && went.read < 12, went.why, left.waiting.length === went.read, left.todo.length === 12 - went.read], [true, "", true, true]);
  const read = new Set(left.waiting.map(s => s.path)); w.asked.length = 0;
  await many.read(folder, left.todo, run());
  eq("went on: none of them is read again", w.asked.filter(p => read.has(p)), []);
  eq("what the others really took is what is reckoned with", Math.round(many.tokens([left.todo[0]]) / 10), 70);
  eq("…more for a longer one", Math.round(many.tokens([{ ...left.todo[0], tokens: left.todo[0].tokens * 3 }]) / 10), 210);
  const all = many.again(folder), rows = many.rows(folder, all);
  eq("all of them wait to be looked at; no card yet", [rows.length, w.cards.size], [12, 0]);
  const no = rows[0].r.id, made = await many.accept(rows, id => id !== no), end = many.again(folder);
  eq("the ticked ones become cards, once; the other is not asked again", [made, w.cards.size, end.had.length, end.no.length, end.todo.length, end.waiting.length], [{ made: 11, failed: 0 }, 11, 11, 1, 0, 0]);
})();
await (async () => {
  const { many, w, folder } = world(6), c = (await many.count(folder, () => {}, () => false))!;
  w.fail = p => (p === "f/2.pdf" ? "timeout" : "");
  const a = await many.read(folder, c.todo, run());
  eq("one that fails does not hold up the others", [a.read, a.failed, a.why, many.again(folder).todo.map(s => s.path)], [5, [{ path: "f/2.pdf", why: "timeout" }], "", ["f/2.pdf"]]);
})();
await (async () => {
  const { many, w, folder } = world(20), c = (await many.count(folder, () => {}, () => false))!;
  w.fail = p => (w.asked.length > 4 ? "NO_CREDIT" : "");
  const a = await many.read(folder, c.todo, run());
  eq("the AI itself is the trouble: it stops at once and says why", [a.why, w.asked.length <= 6, a.failed.length, many.again(folder).waiting.length === a.read], ["NO_CREDIT", true, 0, true]);
})();
await (async () => {
  const { many, w, folder } = world(12), c = (await many.count(folder, () => {}, () => false))!;
  let at = 0, most = 0; const step = (_: number, now: string[]) => { at = now.length; most = Math.max(most, at); };
  w.fail = () => "timeout";
  const a = await many.read(folder, c.todo, { ...run(), step });
  eq("one at a time; no answer three times in a row: it stops and asks", [most, a.failed.length, a.why, w.asked.length], [1, 2, "timeout", 3]);
  w.fail = () => ""; w.asked.length = 0;
  const first = await many.read(folder, many.again(folder).todo.slice(0, 10), run()), rest = many.again(folder);
  eq("10 read + 2 left = the 12 there are", [first.read, rest.waiting.length, rest.todo.length], [10, 10, 2]);
})();
