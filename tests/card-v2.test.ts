// The card of 整理资料, version 2 (user 12-28): 文章概要, 研究流程, 关键词 from AI, each held against the pages like every
// other fact; 文章结构 and 原图与原表 from the plugin's own reading of the text; what has nothing to say is not written.
import { eq } from "./harness";
import { paperPrompt, readReply } from "../src/papers/ask";
import { cardData, flowNote, newCard } from "../src/papers/card";
import { checkReply } from "../src/papers/check";
import { edited, marksOf, update } from "../src/papers/edits";
import { outlineOf } from "../src/papers/outline";

const P1 = "We compared three ways of brewing coffee from the same beans. The beans were ground to a medium size.", P2 = "Cold brew was steeped for 24 h at room temperature. Hot brew was made with water at 90 °C. All samples were filtered through paper.",
  P3 = "The caffeine content was measured by HPLC. Cold brew reached 25 mg per 100 ml.";
const pages = [{ n: 1, text: "Abstract\n" + P1 }, { n: 2, text: P2 }, { n: 3, text: P3 }], q = (page: number, text: string) => [{ page, text }];
const raw = JSON.stringify({
  title: "", author: "", year: "", venue: "", topic: "咖啡/冲煮",
  keywords: [{ word: "cold brew", zh: "冷萃" }, { word: "HPLC", zh: "" }, { word: "espresso", zh: "意式" }, "caffeine"],
  about: [{ say: "比较三种冲煮方法的实验", quotes: q(1, "We compared three ways of brewing coffee from the same beans.") }],
  question: [], finding: [{ say: "冷萃的咖啡因是 25 mg/100 ml", quotes: q(3, "Cold brew reached 25 mg per 100 ml.") }], method: [], data: [], limits: [],
  flow: [
    { id: "a", say: "同一种豆子，中等研磨", after: [], quotes: q(1, "The beans were ground to a medium size.") },
    { id: "b", say: "冷萃：室温泡 24 h", after: ["a"], quotes: q(2, "Cold brew was steeped for 24 h at room temperature.") },
    { id: "c", say: "热泡：90 °C 的水", after: ["a"], quotes: q(2, "Hot brew was made with water at 90 °C.") },
    { id: "x", say: "离心 10 分钟", after: ["b", "c"], quotes: q(2, "All samples were centrifuged for 10 min.") },
    { id: "d", say: "HPLC 测咖啡因", after: ["x"], quotes: q(3, "The caffeine content was measured by HPLC.") },
  ],
});
const reply = readReply(raw)!, got = checkReply(reply, { pages, whole: true });

eq("the request asks for them, in the user's language", ["\"about\": [FACT]", "\"flow\": [STEP]", "\"keywords\": [KEY]", "\"zh\""].map(w => paperPrompt({ pages, whole: true, count: 3, lang: "Chinese", topics: [] }).includes(w)), [true, true, true, true]);
eq("…no Chinese asked of a reader in English", paperPrompt({ pages, whole: true, count: 3, lang: "English", topics: [] }).includes("\"zh\""), false);
eq("文章概要 holds like a fact: its sentence stands on its page", [got.about.say, got.about.quotes.map(x => x.page)], ["比较三种冲煮方法的实验", [1]]);
eq("研究流程: a step whose sentence is not in the document is left out, and what came after it follows the steps before it", got.flow.map(s => [s.say, s.after, s.quotes[0].page]),
  [["同一种豆子，中等研磨", [], 1], ["冷萃：室温泡 24 h", [0], 2], ["热泡：90 °C 的水", [0], 2], ["HPLC 测咖啡因", [1, 2], 3]]);
eq("关键词: only words the document has; how it is said in Chinese beside it", got.keywords, ["冷萃 cold brew", "HPLC", "caffeine"]);
eq("one step alone is no chart", checkReply({ ...reply, flow: reply.flow.slice(0, 1) }, { pages, whole: true }).flow, []);

const outline = outlineOf([{ n: 1, text: "Abstract\n" + P1 + " " + P1 + "\nIntroduction\n" + P1 + " " + P1 }, { n: 2, text: "Methods\n" + P2 + "\nFig. 1. The three ways of brewing.\nTable 1. Caffeine of each sample." }]);
const d = { ...got, path: "cup.pdf", link: "cup.pdf", doi: "", id: "ab12", count: 3, read: [1, 2, 3], all: true, title: "Three ways of brewing", author: "Jane Smith", year: "2022", venue: "Coffee Letters", outline };
const card = newCard(d, "zh");
eq("the card: the year once; 我的笔记 right under the numbers; then the new parts", Object.keys(card), ["cssclasses", "资料", "作者和年份", "核心结论", "关键数据", "我的笔记", "项目", "文章概要", "研究问题", "文章结构", "原图与原表", "研究方法", "局限性", "原文依据", "关键词", "tags", "读了哪几页", "文件指纹", "资料编号"]);
eq("…what they say", [card["资料"], card["作者和年份"], card["文章概要"], card["文章结构"], card["原图与原表"], card["关键词"]],
  ["[[cup.pdf|Three ways of brewing]]", "Jane Smith · 2022 · Coffee Letters", "比较三种冲煮方法的实验",
    ["[[cup.pdf#page=1|Abstract（第 1 页）]]", "[[cup.pdf#page=1|Introduction（第 1–2 页）]]", "[[cup.pdf#page=2|Methods（图 1、表 1，第 2 页）]]"],
    ["[[cup.pdf#page=2|图 1 · The three ways of brewing.（第 2 页）]]", "[[cup.pdf#page=2|表 1 · Caffeine of each sample.（第 2 页）]]"], ["冷萃 cold brew", "HPLC", "caffeine"]]);
eq("…its sentence is among the ones the card rests on", (card["原文依据"] as string[]).some(p => p.includes("文章概要，第 1 页")), true);
eq("a document with none of it: nothing empty is written", ["文章概要", "文章结构", "原图与原表", "关键词"].filter(k => k in newCard({ ...d, about: { say: "", quotes: [] }, keywords: [], outline: { sections: [], figures: [] } }, "zh")), []);
eq("nobody named on it: the year stays after its title", cardData({ ...d, author: "" }, "zh")["资料"], "[[cup.pdf|Three ways of brewing（2022）]]");

eq("研究流程 for the note: Mermaid in a callout Obsidian folds itself, each step with its page, said to be AI's", flowNote(got.flow, "zh"),
  ["> [!note]- 研究流程（AI 整理）", "> ```mermaid", "> flowchart TD", "> " + `  s1["同一种豆子，中等研磨<br/>第 1 页"]`, "> " + `  s2["冷萃：室温泡 24 h<br/>第 2 页"]`, "> " + `  s3["热泡：90 °C 的水<br/>第 2 页"]`, "> " + `  s4["HPLC 测咖啡因<br/>第 3 页"]`,
    ">   s1 --> s2", ">   s1 --> s3", ">   s2 --> s4", ">   s3 --> s4", "> ```", "> 这张图是 AI 按论文里的句子整理的，不是论文的原图；每一步下面是它在论文里的页码。", ""].join("\n"));
eq("…words that would break the drawing are made harmless; no chart = nothing written", [flowNote([{ say: "say \"x\" <b> #1", quotes: [], after: [] }, { say: "b", quotes: [], after: [0] }], "en").includes(`s1["say 'x' #lt;b#gt; #35;1"]`), flowNote([], "zh")], [true, ""]);

// what is yours stays yours, also in the new parts
{
  const had = { ...card, 核对记录: marksOf(card, "zh") }, mine = { ...had, 关键词: ["冷萃", "我自己加的词"] };
  eq("a keyword you added makes that cell yours", edited(mine, "zh"), ["keywords"]);
  const again = update(mine, cardData({ ...d, keywords: ["cold brew"], about: { say: "另一种说法", quotes: [] } }, "zh"), "zh");
  eq("read again: your keywords stay, AI's overview is the new one", [again["关键词"], again["文章概要"]], [["冷萃", "我自己加的词"], "另一种说法"]);
  const old = { 资料: "[[cup.pdf|Three ways（2022）]]", 作者和年份: "Jane Smith · 2022", 核心结论: "x", 文件指纹: "ab12" }, marked = { ...old, 核对记录: "source:1 by:1 question:1 finding:1 method:1 data:1 limits:1 topic:1 proof:1" };
  eq("a card of before: nothing in the new parts counts as changed by you", edited(marked, "zh").filter(k => ["about", "outline", "figures", "keywords"].includes(k)), []);
}

// what a question finds a card by
{
  const { cardText, nearCards } = await import("../src/papers/cite");
  const t = cardText(card);
  eq("the card as AI reads it: its keywords, headings and captions are in it", ["关键词: 冷萃 cold brew; HPLC; caffeine", "文章结构: Abstract（第 1 页）; Introduction（第 1–2 页）; Methods（图 1、表 1，第 2 页）", "原图与原表: 图 1 · The three ways of brewing.（第 2 页）; 表 1 · Caffeine of each sample.（第 2 页）"].map(x => t.includes(x)), [true, true, true]);
  const other = cardText({ 资料: "[[tea.pdf|Green tea and sleep]]", 作者和年份: "Bo Chen · 2020", 核心结论: "晚上喝绿茶的人睡得晚", 文件指纹: "cd34" });
  eq("a question in Chinese finds the card of an English paper by its keyword", nearCards("冷萃的咖啡因有多少", [{ text: other }, { text: t }]).map(c => c.text === t), [true]);
}
