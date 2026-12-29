// A card made before 0.5.6 (论文, 对我的用途) is read like any other and keeps its names; a library follows the way it was begun.
import { eq } from "./harness";
import { cardLink } from "../src/papers/card";
import { cardText } from "../src/papers/cite";
import { rowName, cardProps, editCard, inStyle, oldNamed, styleOf } from "../src/papers/names";
import { PREFIX, bare, topicTag, topicsIn } from "../src/papers/topic";

const old = { cssclasses: "x", 论文: "[[cup.pdf|Lids]]", 核心结论: "9 ℃", 对我的用途: "PRIVATE", tags: ["保温/杯盖"], 文件指纹: "ab" };
const en = { Paper: "[[cup.pdf|Lids]]", "Main result": "9", "Use to me": "PRIVATE", "File fingerprint": "ab" };
eq("read under the names of today, in both languages", [Object.keys(cardProps(old)), Object.keys(cardProps(en)), cardLink(cardProps(old))?.link], [["cssclasses", "资料", "核心结论", "我的笔记", "tags", "文件指纹"], ["Source", "Main result", "My notes", "File fingerprint"], "cup.pdf"]);
eq("what is yours on it never goes to AI", [cardText(cardProps(old)).includes("9 ℃"), cardText(cardProps(old)).includes("PRIVATE"), cardText(cardProps(en)).includes("PRIVATE")], [true, false, false]);
const mine = { 论文: "写了一半", 状态: "x" };
eq("another note with a property 论文 is no card: nothing is read into it", [oldNamed(mine), cardProps(mine) === mine, cardProps(undefined)], [false, true, undefined]);
const fm: Record<string, unknown> = { ...old };
editCard(fm, d => { d["核心结论"] = "8 ℃"; d["资料"] = "[[mug.pdf|Lids]]"; d["项目"] = ["[[A]]"]; delete d.cssclasses; });
eq("written on: its names stay, nothing is there twice", fm, { 论文: "[[mug.pdf|Lids]]", 核心结论: "8 ℃", 对我的用途: "PRIVATE", tags: ["保温/杯盖"], 文件指纹: "ab", 项目: ["[[A]]"] });
const now: Record<string, unknown> = { 资料: "[[a.pdf]]", 文件指纹: "a" };
editCard(now, d => { d["我的笔记"] = "x"; });
eq("a new card as it is", now, { 资料: "[[a.pdf]]", 文件指纹: "a", 我的笔记: "x" });
eq("how a library was begun", [styleOf([]), styleOf([old]), styleOf([{ 资料: "x", tags: ["资料/保温/杯盖"] }]), styleOf([{ 资料: "x", tags: ["重要"] }])], [{ old: false, plain: false }, { old: true, plain: true }, { old: false, plain: false }, { old: false, plain: false }]);
const fresh = { 资料: "[[b.pdf]]", 我的笔记: "", tags: ["保温/杯盖"] };
eq("a new card follows it", [inStyle(fresh, styleOf([old]), PREFIX.zh), inStyle(fresh, styleOf([]), PREFIX.zh)], [{ 论文: "[[b.pdf]]", 对我的用途: "", tags: ["保温/杯盖"] }, { 资料: "[[b.pdf]]", 我的笔记: "", tags: ["资料/保温/杯盖"] }]);
eq("collections by their short names, however deep; a mark of your own is none", [topicsIn(["资料/电路/滤波/低通", "电路/滤波", "资料/电路", "重要", "资料"]), bare("Sources/tea"), topicTag("资料/保温")], [["电路/滤波/低通", "电路/滤波", "电路"], "tea", "资料/保温"]);
eq("the rows on the screen, whatever names the file has", ["论文", "对我的用途", "use to me", "Paper", "核心结论", "DOI"].map(rowName), ["资料", "我的笔记", "my notes", "source", "核心结论", "doi"]);
