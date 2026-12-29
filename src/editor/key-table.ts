// The table of keys (? in the empty line to ask in and while picking; user 12-26: easy to read, only what works
// right here). The same few keys everywhere: the arrows move, Enter does it, Esc goes back, Delete takes away. What is
// used most comes first; groups stand apart, beside each other where there is room and one under the other where not.
import { T } from "../i18n";
import { platform } from "../platform";

export interface KeyGroup { head?: string; keys: readonly (readonly [key: string, does: string])[] }

export function keyTable(parent: HTMLElement, groups: readonly KeyGroup[]): HTMLElement {
  const table = parent.createDiv({ cls: "tl-keytable" });
  for (const g of groups) {
    if (!g.keys.length) continue;
    const el = table.createDiv({ cls: "tl-keygroup" });
    if (g.head) el.createDiv({ cls: "tl-keyhead", text: g.head });
    for (const [key, does] of g.keys) {
      el.createEl("kbd", { text: key });
      el.createSpan({ text: does });
    }
  }
  return table;
}

/** What there is around the line to ask in: only its keys are listed. */
export interface AskPlace { answers: boolean; rounds: number; need: boolean; options: boolean; reads: boolean; notes: boolean; tab: boolean; remove: boolean }

/** The line to ask in. */
export function askKeys(p: AskPlace): KeyGroup[] {
  const k = platform.keyLabels, empty: [string, string][] = [];
  if (p.need) empty.push(["↑", T("选带不带那篇笔记", "that note: with it or not")]);
  else if (p.options) empty.push(["↑", T("选一个 AI 给的答案", "choose one of its answers")]);
  else if (p.answers) empty.push(["↑", T("到回答里挑句子", "pick sentences of the answer")], ["Tab", T("整轮写进正文", "put the whole round into the note")]);
  if (p.remove) empty.push(["Delete", T("删除这个讨论", "delete this discussion")]);
  const more: [string, string][] = [];
  if (p.reads) more.push(["Alt+↓", T("选笔记范围", "choose which notes it reads")]);
  if (p.rounds > 1) more.push([`${k.prev} ${k.next}`, T("上一轮、下一轮", "the round before, after")]);
  if (p.notes) more.push(["[[", T("带上一篇笔记", "add a note")]);
  return [
    { keys: [["Enter", T("发送", "send")], ["Shift+Enter", T("换行", "new line")], ...(p.tab ? [] : [["Esc", T("回到正文", "back to the note")] as const])] },
    { head: T("这一行空着时", "With this line empty"), keys: empty },
    { head: T("其他", "Also"), keys: more },
  ];
}

/** Picking in an answer. */
export const pickKeys = (remove: boolean): KeyGroup[] => [
  { keys: [["← →", T("上一句、下一句", "sentence before, after")], ["↑ ↓", T("上一段、下一段", "paragraph before, after")], ["Enter", T("收下这句", "keep it")], ["Tab", T("把收下的写进正文", "put what is kept into the note")],
    ["Esc", T("不挑了，先留着", "stop; what is kept waits")]] },
  { head: T("多挑几句", "Pick more"), keys: [["Shift+Enter", T("跳过这句", "skip it")], ["Space", T("收下或取消", "keep or let go")], ["Shift+← →", T("连着收下", "keep a stretch")], ["Ctrl+A", T("整轮收下或取消", "all of this round, or none")]] },
  { head: T("其他", "Also"), keys: [[T("直接打字", "Typing"), T("改这句", "edits it")], ["Alt+Q", T("引用来追问", "quote it in your question")], ["Ctrl+C", T("复制", "copy")],
    ...(remove ? [["Delete", T("删除这个讨论", "delete this discussion")] as const] : [])] },
];

/** On a question that was not sent. */
export const heldKeys = (): KeyGroup[] => [
  { keys: [["Enter", T("再问一次", "try again")], ["E", T("改一改再问", "change it first")], ["Delete", T("不问了", "drop it")], ["Esc", T("回到输入行", "back to the line")]] },
];

/** The panel under the note (its columns): one table for all of it, as wide as the panel. */
export const panelKeys = (remove: boolean): KeyGroup[] => [
  { head: T("在回答里", "In an answer"), keys: [["← →", T("上一句、下一句", "sentence before, after")], ["↑ ↓", T("上一段、下一段", "paragraph before, after")], ["Enter", T("收下这句", "keep it")], ["Shift+Enter", T("跳过这句", "skip it")], ["Tab", T("把收下的写进正文", "put what is kept into the note")], ["Alt+Q", T("引用来追问", "quote it in your question")]] },
  { head: T("在追问行", "In the line to ask in"), keys: [["Enter", T("发送", "send")], ["Alt+↓", T("选笔记范围", "choose which notes it reads")], ["Esc", T("到回答里", "into the answers")]] },
  { head: T("面板", "The panel"), keys: [["1–9", T("去第几个讨论", "go to that discussion")], ["F", T("放大这一个，或还原", "only this one, or side by side")], ["-", T("收成小框", "fold to a chip")], ["X", T("从面板拿掉，回答还在", "out of the panel, the answer stays")],
    ...(remove ? [["Delete", T("删除这个讨论", "delete this discussion")] as const] : []), ["L", T("看全部讨论", "all discussions")], ["Esc", T("退回上一步", "one step back")]] },
];
