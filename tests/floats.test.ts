// A table goes to AI with its head and its caption, or not at all (exam 12-28: a table whose head was cut off was read
// with its two columns the wrong way round), and one printed among the references is not cut away with them.
import { eq } from "./harness";
import { clearOfTable, floatsIn } from "../src/papers/floats";
import { pick, wholeOf } from "../src/papers/sections";

const P1 = ["The water was heated in a kettle and poured over the ground coffee in three steps of equal size,", "and the cup was left on the scale so that its weight could be read at any time during the brewing.", "It took three minutes."].join("\n");
const P2 = ["After the last pour the cups were covered with a lid and left on the table for ten more minutes,", "and the temperature of the coffee was then read once more with the same thermometer as before."].join("\n");
const ROWS = ["Light roast 92 88 5.1 4.9", "Dark roast 90 85 5.4 5.2"].join("\n"), HEAD = ["Beans", "Temperature (°C) Acidity (pH)", "Hot", "Cold", "Hot", "Cold"].join("\n");
const C1 = "Table 1. Weight of the coffee in each cup after one, two and three minutes of brewing\n(mean of 6 cups).", C2 = "Table 2. Temperature and acidity of hot and cold coffee (mean of 6 cups).";

// captions below their tables, as many journals print them
const below = [P1, "Cup 1 2 3", "A 20 41 60", "B 21 40 61", C1, HEAD, ROWS, C2, P2].join("\n"), at = (t: string, s: string) => t.indexOf(s);
eq("begun among the cells: from the first line of the head, not from the caption of the table before", below.slice(clearOfTable(below, at(below, "Cold\nHot"), true)).split("\n")[0], "Beans");
eq("…and never later than where it was", clearOfTable(below, at(below, "Cold\nHot"), true) <= at(below, "Cold\nHot"), true);
eq("ended among the cells: with the last of them and the caption below", below.slice(0, clearOfTable(below, at(below, "Dark roast"), false)).split("\n").pop(), C2);
eq("in running text, and at a line that has running text after it, nothing moves", [at(below, "and the cup"), at(below, "After the last")].map(x => clearOfTable(below, x, true) === x), [true, true]);
eq("…nor at the end of a paragraph", clearOfTable(below, at(below, "It took three minutes.") + 22, false), at(below, "It took three minutes.") + 22);

// captions above
const above = [P1, C2, HEAD, ROWS, P2].join("\n");
eq("its caption above goes along", above.slice(clearOfTable(above, at(above, "Dark roast"), true)).split("\n")[0], C2);
eq("…ended in its head: its rows come too, the text after them does not", above.slice(0, clearOfTable(above, at(above, "Hot\nCold") + 3, false)).split("\n").pop(), "Dark roast 90 85 5.4 5.2");

// among the references
const refs = ["12. Baker, T. & Hill, R. The taste of coffee brewed at low temperature over long times.", "J. Food Stud. 12, 30–44 (2018).", C2, HEAD, ROWS, "13. Stone, P. Lids and the cooling of hot drinks in paper cups of several sizes and makes.", "Cup Sci. 3, 101–115 (2021)."].join("\n");
eq("a table among references: its caption and its cells, hardly a line more", floatsIn(refs, 0, refs.length).map(f => refs.slice(f.from, f.to).split("\n").filter(l => /Baker|Stone/.test(l)).length + ":" + [C2, "Beans", "Dark roast"].every(x => refs.slice(f.from, f.to).includes(x))), ["0:true"]);
eq("「Table 2 shows」 in a sentence, and a number alone, are no captions", floatsIn("as Table 2 shows\nTable 2\n3", 0, 30), []);

// a whole document
const para = (n: number) => Array.from({ length: n }, (_, i) => `In run ${i + 1} the water was poured slowly over the coffee and the weight of the cup was written down again,`).join("\n");
const doc = [{ n: 1, text: `Lids and cups\nAbstract\n${para(30)}` }, { n: 2, text: `Methods\n${para(30)}` }, { n: 3, text: `Results\n${para(60).slice(0, 4950)}\n${HEAD}\n${ROWS}\n${C2}\n${para(30)}` }, { n: 4, text: `Conclusions\n${para(20)}\nReferences\n${Array.from({ length: 4 }, (_, i) => `${i + 8}. Mason, J. On the brewing of coffee with water of several temperatures, part ${i + 1} of four.\nJ. Food Stud. ${i + 8}, 1–9 (2017).`).join("\n")}\n12. Baker, T. & Hill, R. The taste of coffee brewed at low temperature over long times.\nJ. Food Stud. 12, 30–44 (2018).\nTable 3. Weight of the cups (mean of 6 cups).\nCup Weight (g)\nA 20\nB 21\n13. Stone, P. Lids and the cooling of hot drinks in paper cups of several sizes and makes.\nCup Sci. 3, 101–115 (2021).` }];
const sent = pick(doc).send.map(p => p.text).join("\n"), whole = (wholeOf(doc) ?? []).map(p => p.text).join("\n");
eq("in parts: a table that is reached comes with its head and its caption", [sent.includes("Light roast 92"), !sent.includes("Light roast 92") || (sent.includes("Temperature (°C) Acidity (pH)") && sent.includes(C2))], [true, true]);
eq("whole: the table among the references is there, the references are not", [whole.includes("Table 3. Weight of the cups"), whole.includes("A 20\nB 21"), whole.includes("Stone, P."), whole.includes("Baker, T."), whole.includes("Mason, J.")], [true, true, false, false, false]);
