// First run, step 1: "Do you know Markdown?" Two big choices; closing the window skips everything.
// Step 2 (AI setup, can be skipped) is the AI setup window, opened by the practice service afterwards.
import { App, Modal } from "obsidian";
import { T } from "../i18n";

export type WelcomeChoice = "learn" | "know" | "closed";

export class WelcomeModal extends Modal {
  private choice: WelcomeChoice = "closed";

  /** aiNext: step 2 (AI setup) follows, so the window says "step 1 of 2". */
  constructor(app: App, private aiNext: boolean, private onChoice: (c: WelcomeChoice) => void) { super(app); }

  onOpen() {
    this.modalEl.addClass("tl-welcome");
    const el = this.contentEl;
    el.createDiv({ cls: "tl-welcome-kicker", text: T("欢迎使用 TeX Lantern", "Welcome to TeX Lantern") + (this.aiNext ? T(" · 第 1 步 / 共 2 步", " · Step 1 of 2") : "") });
    el.createEl("h2", { text: T("你会 Markdown 吗？", "Do you know Markdown?") });
    el.createEl("p", { cls: "tl-welcome-sub", text: T("Markdown 就是用 # 写标题、用 - 列清单、用 $ 写公式这些写法。", "Markdown is writing # for a title, - for a list, $ for a formula, and so on.") });
    this.option("learn", T("不会，带我练练", "Not yet, show me"), T("跟着做几个小练习，每个一两分钟，打对了自动进入下一关", "A few short exercises, a minute or two each; get one right and the next one starts"), true);
    this.option("know", T("会，直接用", "Yes, let me write"), T("跳过练习，提示更少，学会的说明消失得更快", "Skip the practice: fewer hints, and explanations fade sooner"));
    const foot = el.createDiv({ cls: "tl-welcome-foot" });
    foot.createSpan({ text: T("以后可以在设置里改", "You can change this in the settings") + (this.aiNext ? T(" · 第 2 步：准备 AI（可跳过）", " · Step 2: set up AI (can be skipped)") : "") });
    if (this.aiNext) { const dots = foot.createSpan({ cls: "tl-welcome-dots" }); dots.createSpan({ cls: "is-on" }); dots.createSpan(); }
  }

  private option(c: WelcomeChoice, title: string, desc: string, main = false) {
    const b = this.contentEl.createEl("button", { cls: "tl-welcome-option" + (main ? " is-main" : "") });
    b.createDiv({ cls: "tl-welcome-option-title", text: title });
    b.createDiv({ cls: "tl-welcome-option-desc", text: desc });
    b.onclick = () => { this.choice = c; this.close(); };
    if (main) window.setTimeout(() => b.focus(), 0); // Enter picks "show me"
  }

  onClose() {
    this.contentEl.empty();
    this.onChoice(this.choice);
  }
}
