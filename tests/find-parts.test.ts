// 「笔记范围」 (user 12-22): passages of other notes found on this computer for a question, with no AI. Only what the
// question names and this note lacks is looked for; a passage goes only when it brings enough of it.
import { FOUND_MAX, PART_CHARS, findParts, foundBlock, missingTerms, partName, questionTerms, sectionsOf } from "../src/context/find-parts";
import { eq } from "./harness";

const q = "把手冲和法压的萃取率做成对比表";
eq("question words: content words only (no 把手 / 和法 / 对比 / 做成)", questionTerms(q).sort(), ["取率", "手冲", "法压", "萃取"].sort());
eq("numbers count as words", questionTerms("2023 年的 18.6% 是哪次").includes("18.6%"), true);
eq("missing: what this note does not have", missingTerms(q, "手冲的萃取率是 20.1%，法压壶是 18.6%。"), []);
eq("missing: a note with none of it", missingTerms(q, "这个月试了两种方法。").length, 4);

const notes = [
  { path: "咖啡/手冲记录.md", text: "---\ntags: x\n---\n# 3 月测试\n\n手冲三次，萃取率 19.8%、20.1%、20.4%。\n\n# 器具\n\n滤杯和手冲壶。" },
  { path: "旧笔记/法压壶记录.md", text: "# 4 月测试\n\n法压壶四分钟，萃取率 18.6%。" },
  { path: "咖啡/豆子.md", text: "# 产地\n\n萃取率和烘焙有关。" },
  { path: "别的/日记.md", text: "今天天气很好，写了对比表。" },
];
const got = findParts(q, "# 冲煮小结\n\n这个月试了两种方法。", notes);
eq("found: the two passages with the data", got.map(partName).sort(), ["《手冲记录》 › 3 月测试", "《法压壶记录》 › 4 月测试"].sort());
eq("…not one that only repeats words already brought (豆子), not one with nothing (日记)", got.some(p => p.path.includes("豆子") || p.path.includes("日记")), false);
const hand = got.find(p => p.name === "手冲记录");
eq("…each says which words it brings, and a short piece of it", [hand?.terms.includes("手冲"), hand?.snippet.includes("19.8%")], [true, true]);
eq("自动 (named): the same two, their names have the words", findParts(q, "这个月试了两种方法。", notes, true).length, 2);
eq("自动: words only somewhere in a text never bring a note by themselves", findParts("解释公式的含义", "", [{ path: "随笔.md", text: "# 周记\n\n公式和含义都写了。" }], true).length, 0);
eq("…but with 这个文件夹 / 整个笔记库 chosen they do", findParts("解释公式的含义", "", [{ path: "随笔.md", text: "# 周记\n\n公式和含义都写了。" }]).length, 1);
eq("…the properties block never goes", got[0].text.includes("tags"), false);
eq("nothing missing: nothing looked for", findParts(q, "手冲 萃取率 法压", notes), []);
eq("at most FOUND_MAX", findParts("alpha beta gamma delta", "", Array.from({ length: 9 }, (_, i) => ({ path: `n${i}.md`, text: `# H${i}\n\nalpha beta gamma delta ${"x".repeat(i)}` }))).length <= FOUND_MAX, true);
eq("one strong word is enough (a long English word, a number)", findParts("what was the viscosity", "", [{ path: "lab.md", text: "# Oil\n\nviscosity 12 cP" }]).length, 1);
eq("a lone Chinese piece is not", findParts("萃取怎么样", "", [{ path: "a.md", text: "# A\n\n萃取。" }]).length, 0);

const long = "# Big\n\n" + Array.from({ length: 40 }, (_, i) => (i === 30 ? "手冲 萃取率 20%。" : "别的内容 " + "字".repeat(60))).join("\n\n");
const cut = findParts(q, "", [{ path: "big.md", text: long }])[0];
eq("a long passage goes cut, the paragraph with the words kept", [cut.text.length <= PART_CHARS + 2, cut.text.includes("手冲 萃取率 20%")], [true, true]);
eq("sections: headings split a note; a # inside code does not", sectionsOf({ path: "c.md", text: "a\n\n# H\n\nb\n```\n# not\n```" }).map(s => s.heading), ["", "H"]);
eq("as sent: each passage named", foundBlock(got).includes('<passage note="手冲记录" heading="3 月测试">'), true);
eq("as sent: nothing found = nothing added", foundBlock([]), "");

// layer 2: AI says what it lacks
import { neededBack } from "../src/context/prompts";
import { inRange } from "../src/services/task-need";
eq("<need>…</need> read as the words AI lacks; anything else is an answer", [neededBack("<need>法压壶 萃取率</need>"), neededBack("答案 <need>x</need>"), neededBack("| a |")], ["法压壶 萃取率", null, null]);
eq("in range (goes without asking): vault anywhere, folder that folder only, auto and this note never", [inRange("咖啡/a.md", "旧/b.md", "auto"), inRange("咖啡/a.md", "旧/b.md", "vault"), inRange("咖啡/a.md", "咖啡/x/b.md", "folder"), inRange("咖啡/a.md", "旧/b.md", "folder"), inRange("咖啡/a.md", "咖啡/b.md", "note")], [false, true, true, false, false]);

// code review 12-22: a character cut between two pieces of a command-line AI's output is put together again
import { PassThrough } from "node:stream";
import { onText } from "../src/ai/cli/on-text";
{
  const s = new PassThrough(), got: string[] = [], b = Buffer.from("咖啡水温的中文回答"), i = b.indexOf(Buffer.from("温")) + 1;
  onText(s, t => got.push(t));
  s.write(b.subarray(0, i)); s.write(b.subarray(i));
  await new Promise(r => setTimeout(r, 5));
  eq("command-line output: a Chinese character cut in two arrives whole (no �)", got.join(""), "咖啡水温的中文回答");
}

// code review 12-22: unsent questions and unfinished reviews are kept per vault (Obsidian's own per-vault storage)
import { loadLocal, saveLocal, useVaultStorage } from "../src/platform/vault-local";
{
  const vault = () => { const m = new Map<string, unknown>(); return { loadLocalStorage: (k: string) => m.get(k) ?? null, saveLocalStorage: (k: string, v: unknown) => { if (v === null) m.delete(k); else m.set(k, v); } }; };
  const a = vault(), b = vault();
  useVaultStorage(a); saveLocal("tl-test", { "日记.md": "vault A secret" });
  useVaultStorage(b);
  eq("per vault: another vault with the same note path sees nothing", loadLocal("tl-test"), null);
  useVaultStorage(a);
  eq("per vault: its own vault still has it", loadLocal<Record<string, string>>("tl-test")?.["日记.md"], "vault A secret");
  saveLocal("tl-test", null);
  eq("per vault: cleared = gone", loadLocal("tl-test"), null);
  useVaultStorage(null);
}
