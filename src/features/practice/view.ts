// The level cards in the right sidebar (game-style practice): intro card → basic levels → advanced levels → graduation card.
// The practice note stays on the left; typing there is checked and a correct answer moves to the next level.
import { ItemView, MarkdownView, WorkspaceLeaf, debounce } from "obsidian";
import type TexLantern from "../../main";
import { KEYS, LANG, T, withKeys } from "../../i18n";
import { platform } from "../../platform";
import { Check, levelLine, levelsFor, practiceArea } from "./levels";

export const LEVEL_VIEW = "tex-lantern-levels";

export interface PracticeProgress { level: number; done: string[] } // level: 0 = intro card, 1..N = levels, N+1 = graduated

export class LevelView extends ItemView {
  private feedback: Check = null;
  private passing = false;
  private startedAt = Date.now();

  constructor(leaf: WorkspaceLeaf, readonly plugin: TexLantern) { super(leaf); }
  getViewType() { return LEVEL_VIEW; }
  getDisplayText() { return T("TeX Lantern 闯关", "TeX Lantern levels"); }
  getIcon() { return "graduation-cap"; }

  async onOpen() {
    this.draw();
    this.registerEvent(this.app.workspace.on("editor-change", (editor, info) => {
      if (this.plugin.isPracticeFile(info.file)) this.onEdit(editor.getValue());
    }));
  }

  /** The levels on this device (no AI level on phones and tablets). */
  private get levels() { return levelsFor(platform.ai); }
  private get progress(): PracticeProgress { return this.plugin.settings.practice; }
  private get zh() { return LANG === "zh"; }

  /** Typing in the practice note: check the current level's area (after a short pause). */
  private onEdit = debounce((note: string) => {
    const lv = this.progress.level - 1;
    if (lv < 0 || lv >= this.levels.length || this.passing) return;
    const area = practiceArea(note, lv);
    if (area === null) return;
    const r = this.levels[lv].check(area, this.zh, { aiUsed: this.plugin.aiAcceptedAt > this.startedAt });
    if (r?.ok) { void this.pass(lv); return; }
    this.feedback = r;
    this.draw();
  }, 700, true);

  private async pass(lv: number) {
    const s = this.plugin.settings;
    this.passing = true;
    this.feedback = { ok: true };
    const level = this.levels[lv];
    if (!this.progress.done.includes(level.id)) this.progress.done.push(level.id);
    // A skill shown in a level is learned: its everyday hints fade sooner
    for (const id of level.rules) s.learned[id] = Math.max(s.learned[id] ?? 0, Math.ceil(s.fadeAfter / 2));
    await this.plugin.saveData(s);
    this.draw();
    window.setTimeout(() => { this.passing = false; void this.go(lv + 2); }, 1400);
  }

  /** Show card n (0 intro, 1..N levels, N+1 graduation) and put the cursor in that level's practice area. */
  async go(n: number) {
    this.progress.level = Math.max(0, Math.min(n, this.levels.length + 1));
    this.feedback = null;
    this.startedAt = Date.now();
    await this.plugin.saveData(this.plugin.settings);
    this.draw();
    if (n >= 1 && n <= this.levels.length) this.focusArea(n - 1);
  }

  private focusArea(lv: number) {
    const leaf = this.app.workspace.getLeavesOfType("markdown").find(l => this.plugin.isPracticeFile((l.view as MarkdownView).file));
    if (!leaf) return;
    const editor = (leaf.view as MarkdownView).editor;
    const line = levelLine(editor.getValue(), lv);
    if (line < 0) return;
    if (line + 1 >= editor.lineCount() || editor.getLine(line + 1).trim() !== "") editor.replaceRange("\n", { line, ch: editor.getLine(line).length });
    this.app.workspace.setActiveLeaf(leaf, { focus: true });
    editor.setCursor({ line: line + 1, ch: editor.getLine(line + 1).length });
    editor.scrollIntoView({ from: { line, ch: 0 }, to: { line: line + 3, ch: 0 } }, true);
  }

  draw() {
    const el = this.contentEl;
    el.empty();
    el.addClass("tl-levels");
    const n = this.progress.level;
    if (n <= 0) this.intro(el);
    else if (n > this.levels.length) this.graduate(el);
    else this.level(el, n - 1);
  }

  private intro(el: HTMLElement) {
    const card = el.createDiv({ cls: "tl-card" });
    card.createDiv({ cls: "tl-card-kicker", text: "TeX Lantern" });
    card.createEl("h3", { text: T("边打字边学会 Markdown 和公式", "Learn Markdown and formulas as you type") });
    card.createEl("p", { text: withKeys(T(
      "TeX Lantern 帮第一次用 Markdown 的人快速上手：写标题、清单、表格，还有 LaTeX 数学公式。打字时光标后面会出现灰字，按 Tab 就用它，Esc 不要它。",
      "TeX Lantern helps first-time Markdown users get going fast: titles, lists, tables, and LaTeX math formulas. While you type, gray text appears after the cursor: Tab takes it, Esc dismisses it.")) });
    const basic = this.levels.filter(l => l.stage === "basic").length;
    card.createEl("p", { text: T(
      `一共 ${this.levels.length} 关，每关只学一件事。前 ${basic} 关是基础关：标题、清单、公式这些最常用的；后面是进阶关，看看 TeX Lantern 还能帮你做什么。左边是练习笔记，就在每关下面的空行里打，打对了自动进入下一关。`,
      `${this.levels.length} short levels, one thing each. The first ${basic} are the basics: titles, lists, formulas. The rest are advanced: what else TeX Lantern can do for you. The practice note is on the left; type under each level and you move on when it is right.`) });
    const row = card.createDiv({ cls: "tl-card-actions" });
    row.createEl("button", { text: T("开始闯关", "Start"), cls: "mod-cta" }).onclick = () => void this.go(1);
  }

  private level(el: HTMLElement, lv: number) {
    const L = this.levels[lv], zh = this.zh;
    const bar = el.createDiv({ cls: "tl-progress" });
    bar.createDiv({ cls: "tl-progress-fill" }).style.width = `${(lv / this.levels.length) * 100}%`;
    const card = el.createDiv({ cls: "tl-card" + (this.feedback?.ok ? " is-passed" : "") });
    if (L.stage === "advanced" && this.levels[lv - 1]?.stage === "basic")
      card.createDiv({ cls: "tl-card-ok", text: T("🎉 基础关全部完成！下面是进阶关，不想玩可以点「跳过」或直接关掉。", "🎉 Basics done! Next are the advanced levels — skip them or close this any time.") });
    const stage = L.stage === "basic" ? T("基础", "Basics") : T("进阶", "Advanced");
    card.createDiv({ cls: "tl-card-kicker", text: `${stage} · ` + T(`第 ${lv + 1} 关 / 共 ${this.levels.length} 关`, `Level ${lv + 1} of ${this.levels.length}`) + (L.optional ? T("（可选）", " (optional)") : "") });
    card.createEl("h3", { text: zh ? L.title.zh : L.title.en });
    card.createDiv({ cls: "tl-card-goal", text: "🎯 " + (zh ? L.goal.zh : L.goal.en) });
    card.createEl("p", { cls: "tl-card-tip", text: withKeys((zh ? L.tip.zh : L.tip.en).replace("AI 快捷键", KEYS.ai).replace("the AI hotkey", KEYS.ai)) });
    const fb = this.feedback;
    if (fb?.ok) card.createDiv({ cls: "tl-card-ok", text: T("✓ 做对了！", "✓ Well done!") });
    else if (fb) card.createDiv({ cls: "tl-card-fix", text: "💡 " + fb.fix });
    if (L.id === "ai" && !platform.ai)
      card.createDiv({ cls: "tl-card-tip", text: T("手机和平板上没有 AI，这关直接点「跳过」。", "There is no AI on phones and tablets: just press Skip.") });
    else if (L.id === "ai" && !(this.plugin.settings.aiReady && this.plugin.settings.aiConsent))
      card.createEl("button", { text: T("还没装 AI？打开 AI 引导", "No AI yet? Open AI setup") }).onclick = () => this.plugin.openAiSetup();
    const row = card.createDiv({ cls: "tl-card-actions" });
    row.createEl("button", { text: T("上一关", "Back") }).onclick = () => void this.go(lv);
    row.createEl("button", { text: T("回到练习区", "Go to practice") }).onclick = () => this.focusArea(lv);
    row.createEl("button", { text: T("跳过", "Skip") }).onclick = () => void this.go(lv + 2);
  }

  private graduate(el: HTMLElement) {
    const done = new Set(this.progress.done);
    const card = el.createDiv({ cls: "tl-card is-passed" });
    card.createDiv({ cls: "tl-card-kicker", text: T("通关！", "All levels done!") });
    card.createEl("h3", { text: T("🎓 你已经会用 Markdown 了", "🎓 You can use Markdown now") });
    card.createEl("p", { text: T("学会的本领：", "What you learned:") });
    const ul = card.createEl("ul", { cls: "tl-skills" });
    for (const L of this.levels) ul.createEl("li", { text: (done.has(L.id) ? "✓ " : "○ ") + (this.zh ? L.skill.zh : L.skill.en), cls: done.has(L.id) ? "is-done" : "" });
    card.createEl("p", { text: T(
      "以后在任何笔记里都会这样提示，用熟了的提示会慢慢变少。想再练：命令面板搜“闯关”。",
      "It helps like this in every note, and hints you have mastered fade away. To practice again, search “levels” in the command palette.") });
    const row = card.createDiv({ cls: "tl-card-actions" });
    row.createEl("button", { text: T("再来一遍", "Play again") }).onclick = () => { this.progress.done = []; void this.go(1); };
    row.createEl("button", { text: T("完成", "Done"), cls: "mod-cta" }).onclick = () => this.leaf.detach();
  }
}

