// The words of 「笔记范围：…」 (user 12-22; 「会读」 until 12-29, when 资料范围 came to stand beside it): the first line under the request box, the choice under a follow-up, and the
// menu of the four ranges. 自动 says that it asks before another note goes along (user 12-26), so it never looks like
// 这一篇, where nothing else is ever looked for.
import { T } from "../i18n";
import type { RefScope } from "./scope";

/** 自动 asks before a note it found goes along (`ask`: until you said it need not in this vault); a folder or the vault, chosen by you, does not. */
export const asksFirst = (scope: RefScope, ask: boolean) => scope === "auto" && ask;
/** Whether 自动 asks, and changing that (one setting for the whole vault). */
export interface AskFirst { on(): boolean; set(ask: boolean): void }

const WORDS: Record<RefScope, () => string> = {
  auto: () => T("自动", "Auto"), note: () => T("这一篇", "This note"), folder: () => T("这个文件夹", "This folder"), vault: () => T("整个笔记库", "The whole vault"),
};
/** 「自动」 / 「这一篇」…: the name of a range. */
export const rangeWord = (scope: RefScope, ask = true) => WORDS[scope]() + (scope === "auto" && !ask ? T("（不用问）", " (no asking)") : "");

/** 「笔记范围：自动（先这一篇）」 / 「笔记范围：这个文件夹 · 这一篇 + 1 段」: what the next request reads. */
export function readWords(scope: RefScope, found: number, ask = true): string {
  const more = found ? T(` + ${found} 段`, ` + ${found} passage${found > 1 ? "s" : ""}`) : "", here = T("这一篇", "this note") + more;
  const what = scope === "auto" && !ask ? T("自动（不用问） · ", "auto (no asking) · ") + here : scope === "auto" ? (found ? T("自动 · ", "auto · ") + here : T("自动（先这一篇）", "auto (this note first)"))
    : scope === "folder" ? T("这个文件夹 · ", "this folder · ") + here : scope === "vault" ? T("整个笔记库 · ", "the vault · ") + here : here;
  return T("笔记范围：", "Notes: ") + what;
}

/** What is known of the ranges, for the menu (left out = not said). */
export interface RangeFacts { folder: string; inFolder: number; inVault: number }
export interface RangeChoice { scope: RefScope; label: string; hint: string }

/** The choices, each with a word on what it does. */
export function scopeChoices(facts?: RangeFacts, ask = true): RangeChoice[] {
  const notes = (n: number) => T(`${n} 篇`, `${n} notes`);
  const hints: Record<RefScope, string> = {
    auto: ask ? T("先这一篇；要读别的会先问你", "this note first; asks before it reads another") : T("先这一篇；找到别的直接带上", "this note first; what it finds goes along"),
    note: T("只读这里，不找别的", "only here, looks nowhere else"),
    folder: facts ? (facts.folder ? facts.folder + " · " : "") + notes(facts.inFolder) : "",
    vault: facts ? notes(facts.inVault) : "",
  };
  return (["auto", "note", "folder", "vault"] as const).map(scope => ({ scope, label: WORDS[scope](), hint: hints[scope] }));
}

/** 「笔记范围」 of a discussion's next question: how it stands, the menu, a choice made. */
export interface RangePick { choices(): RangeChoice[]; current(): RefScope; pick(scope: RefScope): void; /** 先问我 / 不用问, for 自动 (none = not offered). */ ask?: AskFirst }
