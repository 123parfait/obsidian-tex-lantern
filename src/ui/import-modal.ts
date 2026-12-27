// 从备份导入 (stage 3 S5, user 12-20: an import never overwrites a discussion without asking). What the backup holds
// is shown first: new ones come in, the ones that say exactly the same are skipped, and each one that says something
// else than yours is listed with a choice: keep yours (the default), take the backup's, or keep both. Cancel = nothing
// is imported at all.
import { roundCount } from "../discuss/round-count";
import { App, Modal, Notice, Setting } from "obsidian";
import { T } from "../i18n";
import type { ClashChoice, ImportPlan } from "../discuss/history-merge";
import type { KeptTalk } from "../discuss/history-format";

/** What the notice says after an import (also when nothing had to be chosen). */
export function importedWords(plan: ImportPlan, n: number): string {
  const same = plan.same ? T(`，${plan.same} 段和你这里的一模一样，已跳过`, `; ${plan.same} identical to yours, skipped`) : "";
  return T(`从备份导入了 ${n} 段讨论${same}`, `${many(n, "discussion", "discussions")} imported from the backup${same}`);
}

/** "1 round", "2 rounds" (English only). */
const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;

/** "12-20 19:55" (with the year when it is not this year). */
export function shortWhen(ms: number, now = Date.now()): string {
  const d = new Date(ms), two = (n: number) => String(n).padStart(2, "0");
  const day = `${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`;
  return d.getFullYear() === new Date(now).getFullYear() ? day : `${d.getFullYear()}-${day}`;
}

/** One discussion in a line: its first question, its note, how many rounds, when it was last used. */
export function talkLine(t: KeptTalk): { ask: string; about: string } {
  const ask = (t.rounds[0]?.request || t.source).replace(/^[;；]+/, "").trim() || T("（没有问题文字）", "(no question text)");
  const note = t.note.split("/").pop()?.replace(/\.md$/, "") ?? t.note;
  const when = shortWhen(t.usedAt);
  return { ask, about: T(`「${note}」· ${roundCount(t.rounds)} 轮 · 最后 ${when}`, `“${note}” · ${many(roundCount(t.rounds), "round", "rounds")} · last ${when}`) };
}

const CHOICES: { value: ClashChoice; zh: string; en: string }[] = [
  { value: "mine", zh: "保留现有", en: "Keep mine" },
  { value: "theirs", zh: "用导入的", en: "Use the backup's" },
  { value: "both", zh: "两份都留", en: "Keep both" },
];

/** One side of a clash, round by round; a round the other side does not have the same is marked. */
function drawSide(el: HTMLElement, name: string, t: KeptTalk, other: KeptTalk) {
  const col = el.createDiv({ cls: "tl-import-side-col" });
  col.createDiv({ cls: "tl-import-side-name", text: `${name} · ${many(roundCount(t.rounds), T("轮", "round"), T("轮", "rounds"))}${t.unread ? T(" · 有没读的回答", " · an answer not read yet") : ""}` });
  t.rounds.forEach((r, i) => {
    const o = other.rounds[i];
    const same = !!o && o.request === r.request && o.answer === r.answer && o.taken === r.taken;
    const round = col.createDiv({ cls: "tl-import-round" + (same ? "" : " is-diff") });
    round.createDiv({ cls: "tl-import-q", text: T("问：", "Q: ") + r.request });
    round.createDiv({ cls: "tl-import-a", text: (r.asked ? T("AI 反问：", "AI asked: ") : T("答：", "A: ")) + r.answer + (r.taken ? T("（已放进正文）", " (put into the note)") : "") });
  });
}

export class ImportModal extends Modal {
  private chosen: ClashChoice[];
  constructor(app: App, private plan: ImportPlan, private apply: (choose: (i: number) => ClashChoice) => number) {
    super(app);
    this.chosen = plan.clash.map(() => "mine");
  }

  onOpen() {
    const el = this.contentEl, p = this.plan;
    el.empty();
    this.titleEl.setText(T("从备份导入讨论", "Import discussions from a backup"));
    const total = p.fresh.length + p.same + p.clash.length;
    el.createDiv({ cls: "tl-import-total", text: T(`备份中共有 ${total} 段讨论`, `The backup holds ${many(total, "discussion", "discussions")}`) });
    const sum = el.createEl("ul", { cls: "tl-import-sum" });
    const line = (cls: string, text: string) => sum.createEl("li", { cls: `tl-import-${cls}`, text });
    if (p.fresh.length) line("fresh", T(`${p.fresh.length} 段新讨论，将自动导入`, `${p.fresh.length} new, will come in`));
    if (p.same) line("same", T(`${p.same} 段已有相同记录，将跳过`, `${p.same} already here exactly the same, skipped`));
    if (p.clash.length) line("clash", T(`${p.clash.length} 段内容不同，需要你选择`, `${p.clash.length} different from yours: your choice`));
    el.createDiv({ cls: "tl-import-safe", text: T("正在打开的讨论会受到保护，不会被覆盖。", "A discussion open now is protected: it is never replaced.") });
    const selects: HTMLSelectElement[] = [];
    new Setting(el).setName(T("全部", "All of them"))
      .addButton(b => b.setButtonText(T("保留现有", "Keep mine")).onClick(() => all("mine")))
      .addButton(b => b.setButtonText(T("用导入的", "Use the backup's")).onClick(() => all("theirs")))
      .addButton(b => b.setButtonText(T("两份都留", "Keep both")).onClick(() => all("both")));
    const all = (c: ClashChoice) => { this.chosen.fill(c); for (const s of selects) s.value = c; };
    const list = el.createDiv({ cls: "tl-import-list" });
    p.clash.forEach(({ mine, theirs }, i) => {
      const row = list.createDiv({ cls: "tl-import-row" });
      row.createDiv({ cls: "tl-import-ask", text: talkLine(mine).ask });
      row.createDiv({ cls: "tl-import-side", text: T("你这里：", "Yours: ") + talkLine(mine).about });
      row.createDiv({ cls: "tl-import-side", text: T("备份里：", "Backup: ") + talkLine(theirs).about });
      const look = row.createEl("button", { cls: "tl-import-look", text: T("查看内容", "Show content") });
      const body = row.createDiv({ cls: "tl-import-body" });
      body.hide();
      look.addEventListener("click", () => {
        const open = !body.isShown();
        if (open && !body.childElementCount) { drawSide(body, T("你这里", "Yours"), mine, theirs); drawSide(body, T("备份里", "Backup"), theirs, mine); }
        body.toggle(open);
        look.setText(open ? T("收起内容", "Hide content") : T("查看内容", "Show content"));
      });
      const sel = row.createEl("select", { cls: "dropdown tl-import-pick", attr: { "aria-label": T("这段讨论怎么办", "What to do with this discussion") } });
      for (const c of CHOICES) sel.createEl("option", { text: T(c.zh, c.en), attr: { value: c.value } });
      sel.value = this.chosen[i];
      sel.addEventListener("change", () => { this.chosen[i] = sel.value as ClashChoice; });
      selects.push(sel);
    });
    new Setting(el)
      .addButton(b => b.setButtonText(T("取消（什么都不导入）", "Cancel (import nothing)")).onClick(() => this.close()))
      .addButton(b => b.setButtonText(T("导入", "Import")).setCta().onClick(() => {
        new Notice(importedWords(p, this.apply(i => this.chosen[i] ?? "mine")));
        this.close();
      }));
  }

  onClose() { this.contentEl.empty(); }
}
