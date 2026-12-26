// Under AI's 「还缺：…」 (「会读」 layer 2, user 12-22): what was found for it on this computer outside the range you
// chose, and whether AI may read it: 给 / 不给 / 先看看这段 (opens that note there, in a new tab).
import { T } from "../i18n";
import { readSource } from "./source-rows";
import type { TalkBlockHost } from "./talk-block";

export function needCard(host: TalkBlockHost, talk: number, row: HTMLElement) {
  const o = host.needOffer?.(talk), p = o?.parts[0];
  if (!o || !p) return;
  const card = row.createDiv({ cls: "tl-talk-need" });
  const say = card.createDiv({ cls: "tl-talk-need-say" });
  say.appendText(T(`在${p.where}找到 `, `Found in ${p.where}: `));
  say.createEl("strong", { text: `《${p.name}》` + (p.heading ? ` › ${p.heading}` : "") });
  say.appendText(T(`（${p.size} 字），给 AI 读吗？`, ` (${p.size} characters). Let AI read it?`));
  const acts = card.createDiv({ cls: "tl-talk-need-acts" });
  const button = (text: string, cls: string, run: () => void) => {
    const b = acts.createEl("button", { cls: "tl-talk-need-b " + cls, text });
    b.addEventListener("mousedown", e => e.preventDefault());
    b.addEventListener("click", e => { e.preventDefault(); e.stopPropagation(); run(); });
  };
  button(T("给", "Yes"), "mod-cta", () => host.needAct?.(talk, true));
  button(T("不给", "No"), "", () => host.needAct?.(talk, false));
  button(T("先看看这段", "Look at it first"), "", () => { host.sources?.open(readSource(p)); });
}
