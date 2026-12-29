// 「资料范围：11 篇」 (user 12-29): what is looked in by itself is one line however many there are; a press on a row takes
// one out for this question or back. Your own files are not in here.
import { sourceRows } from "../src/editor/ask-sources";
import { isCard } from "../src/context/find-parts";
import type { FoundPart } from "../src/context/find-parts";
import { eq } from "./harness";

const there = (n: number, most = 12) => ({ most, list: Array.from({ length: n }, (_, i) => ({ path: `c${i + 1}.md`, name: `Smith ${2000 + i}`, title: i ? `Cups ${i}` : "Smith 2000" })) });
const card = (path: string) => ({ key: path + "#", path, name: path, heading: "", text: "x", snippet: "", terms: [], fits: 3 }) as FoundPart;
const see = (n: number, o: { out?: string[]; cards?: string[]; goes?: string[] } = {}) => sourceRows({ there: there(n), cards: (o.cards ?? []).map(card), goes: p => !!o.goes?.includes(p), out: p => !!o.out?.includes(p) });

const few = see(3), one = see(3, { out: ["c2.md"] }), many = see(126), took = see(126, { out: ["c2.md"] });
eq("all of them, and the same line for one taken out", [[few.on, few.all, few.searched], [one.on, one.all, one.searched], one.rows.map(r => r.on)], [[3, 3, 3], [2, 3, 2], [true, false, true]]);
eq("a title that only says the name again is left out", few.rows.map(r => r.title), ["", "Cups 1", "Cups 2"]);
eq("126 of them: the nearest 12 are listed and searched, the number says of how many", [many.on, many.all, many.rows.length], [12, 126, 12]);
eq("…one taken out stays in the list (to be put back), the next nearest comes in its place", [took.on, took.rows.length, took.rows[1].on, took.rows.at(-1)?.path], [12, 13, false, "c13.md"]);
eq("a card that is searched is no row of its own; one that is not searched is, ticked when it goes along", [see(3, { cards: ["c1.md"] }).rows.length, see(0, { cards: ["c1.md", "c2.md"], goes: ["c2.md"] }).rows.map(r => r.on)], [3, [false, true]]);
eq("nothing there: no line", see(0).all, 0);
eq("a card found by itself is a source; a file you put on yourself, or a note, is not", [isCard(card("a")), isCard({ ...card("a"), fits: undefined })], [true, false]);
