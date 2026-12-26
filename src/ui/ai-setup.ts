// First-run AI setup: check Claude Code and Codex, show what to do for each
// (install / sign in / use it), or skip and do it later in the settings. Shown once; reopen from settings or the palette.
import { Modal, Notice } from "obsidian";
import type { AiCtx, AppCtx } from "../plugin-context";
import { openTerminal } from "../ai/cli/setup";
import type { AiProvider, ToolState } from "../ai/provider";
import { listProviders } from "../ai/providers";
import { LANG, T } from "../i18n";
import { chooseAi, noteCheck } from "../settings/settings";
import { drawKeyCard, newKeyCard } from "./ai-setup-key";
import { LOCAL_MODELS, aiWayOf, chooseWay } from "../settings/ai-way";
import { platform } from "../platform";

type State = ToolState | "checking" | Error;

export class AiSetupModal extends Modal {
  private states: Record<string, State> = {};
  private hint = "";
  private key = newKeyCard();
  private closed = false;

  constructor(readonly plugin: AiCtx & AppCtx, private onDone?: () => void) { super(plugin.app); }

  onOpen() {
    this.modalEl.addClass("tl-setup");
    this.titleEl.setText(T("先把 AI 准备好（可以跳过）", "Set up AI first (you can skip)"));
    void this.check();
  }

  onClose() {
    this.closed = true; // a check still running must not change anything once the window is gone
    const s = this.plugin.settings;
    s.aiSetupDone = true; // skipping counts too: it is in the settings any time
    void this.plugin.saveNow().then(() => this.onDone?.());
  }

  private ready = (st: State | undefined) => !!st && typeof st === "object" && !(st instanceof Error) && !!st.path && !!st.signedIn;

  async check() {
    const p = this.plugin, s = p.settings;
    const providers = listProviders().filter(pr => !pr.http && !pr.advanced); // a web API is set up in the settings (address + key)
    for (const pr of providers) this.states[pr.id] = "checking";
    this.draw();
    await Promise.all(providers.map(async pr => {
      try {
        const st = await pr.inspect(s.aiCommand && s.aiBackend === pr.id ? s.aiCommand : "");
        this.states[pr.id] = st;
        if (st.path) await p.refreshModels(pr, st.path, st.version);
      } catch (e) { this.states[pr.id] = e as Error; }
      if (!this.closed) this.draw();
    }));
    if (this.closed) return;
    // Only note what was found: the user turns AI on with "Use this" (skipping leaves AI as it was, off stays off)
    noteCheck(s, providers.filter(pr => this.ready(this.states[pr.id])).map(pr => pr.id));
    await p.saveNow();
    this.draw();
  }

  private draw() {
    const el = this.contentEl;
    el.empty();
    const how = ";;";
    el.createEl("p", { cls: "tl-setup-why", text: T(
      `公式、清单、表格这些提示都在本地，不用 AI。AI 用来回答你在请求框里写的要求（${how} 打开），比如续写、改写、解释。选一种方式开启；跳过的话笔记内容什么都不会发出去。`,
      `Formula, list and table hints all work locally, without AI. AI answers what you write in the request box (${how} opens it): go on writing, rewrite, explain. Pick one way to turn it on; if you skip, nothing from your notes is ever sent.`) });
    el.createEl("p", { cls: "tl-setup-why", text: T(
      "下面先看看这台电脑上有没有装 Claude Code 或 Codex、有没有登录：可能会让它回答一句很短的测试，不带任何笔记内容。",
      "Below, it looks whether Claude Code or Codex is installed and signed in on this computer: it may ask one very short test question, with nothing from your notes.") });
    const tools = listProviders().filter(x => !x.http && !x.advanced);
    if (tools.length) {
      el.createDiv({ cls: "tl-setup-group", text: T("用电脑上已有的 AI（走你的订阅）", "Use an AI already on this computer (your subscription)") });
      for (const pr of tools) this.row(el, pr);
    }
    el.createDiv({ cls: "tl-setup-group", text: T("用自己的 API Key（电脑和手机都能用）", "Use your own API key (computer and phone)") });
    drawKeyCard(el, this.plugin, this.key, () => { if (!this.closed) this.draw(); });
    if (platform.cli) this.localGroup(el);
    if (this.hint) el.createEl("p", { cls: "tl-setup-hint", text: this.hint });
    const foot = el.createDiv({ cls: "tl-setup-actions" });
    const checking = Object.values(this.states).some(x => x === "checking");
    const again = foot.createEl("button", { text: T("重新检测", "Check again") });
    again.disabled = checking;
    again.onclick = () => { this.hint = ""; void this.check(); };
    const on = this.plugin.settings.aiConsent && this.plugin.settings.aiBackend !== "off";
    foot.createEl("button", { text: on ? T("完成", "Done") : T("先不用 AI，以后在设置里开", "Not now, turn it on later in settings"), cls: on ? "mod-cta" : "" })
      .onclick = () => this.close();
  }

  /** A model on this computer (Ollama, LM Studio): no key, nothing leaves it; its model is picked in the settings. */
  private localGroup(el: HTMLElement) {
    const s = this.plugin.settings;
    el.createDiv({ cls: "tl-setup-group", text: T("用本地模型（不联网）", "Use a local model (offline)") });
    const row = el.createDiv({ cls: "tl-setup-tool" + (aiWayOf(s) === "local" ? " is-chosen" : "") });
    const info = row.createDiv({ cls: "tl-setup-info" });
    info.createDiv({ cls: "tl-setup-name", text: "Ollama / LM Studio" });
    info.createDiv({ cls: "tl-setup-sub", text: T("先装好并打开它、下载一个模型；选好后在设置里挑模型、点「检测」", "Install and open it and download a model first; then pick the model in the settings and click Check") });
    const acts = row.createDiv({ cls: "tl-setup-acts" });
    for (const m of LOCAL_MODELS) {
      const b = acts.createEl("button", { text: T(`用 ${m.name}`, `Use ${m.name}`) });
      b.onclick = async () => {
        this.plugin.ai.stop(); s.aiBaseUrl = m.base; chooseWay(s, "local", () => true);
        await this.plugin.saveNow(); this.hint = T(`已选 ${m.name}：在设置 → TeX Lantern → 用哪个 AI 里挑模型、点「检测」。`, `${m.name} chosen: pick its model under Settings → TeX Lantern → Which AI, then click Check.`); this.draw();
      };
    }
  }

  private row(el: HTMLElement, pr: AiProvider) {
    const s = this.plugin.settings, st = this.states[pr.id];
    const row = el.createDiv({ cls: "tl-setup-tool" + (s.aiBackend === pr.id ? " is-chosen" : "") });
    const info = row.createDiv({ cls: "tl-setup-info" });
    info.createDiv({ cls: "tl-setup-name", text: pr.name });
    const sub = st === "checking" || !st ? T("检测中…（会发一个很小的测试请求）", "Checking… (one tiny test request)")
      : st instanceof Error ? plainError(pr.name, st)
      : !st.path ? T("还没安装", "Not installed")
      : `v${st.version ?? "?"} · ` + (st.signedIn ? T("✓ 已就绪", "✓ Ready") : T("还没登录", "Not signed in"));
    info.createDiv({ cls: "tl-setup-sub" + (this.ready(st) ? " is-ok" : ""), text: sub });
    if (!st || st === "checking") return;
    const acts = row.createDiv({ cls: "tl-setup-acts" });
    const btn = (text: string, primary: boolean, run: () => void | Promise<void>) => {
      const b = acts.createEl("button", { text, cls: primary ? "mod-cta" : "" });
      b.onclick = () => { void run(); };
    };
    const term = (cmd: string, hint: string) => { openTerminal(cmd, LANG === "zh"); this.hint = hint; this.draw(); };
    const copy = (cmd: string) => { void navigator.clipboard.writeText(cmd); new Notice(T("已复制：", "Copied: ") + cmd); };
    if (st instanceof Error || !st.path) {
      btn(T("安装", "Install"), true, () => term(pr.command("install", null), T(
        "已打开一个窗口运行官方安装命令。装完回来点「重新检测」。", "A window is running the official install command. When it finishes, click Check again.")));
      btn(T("复制命令", "Copy command"), false, () => copy(pr.command("install", null)));
    } else if (!st.signedIn) {
      btn(T("登录", "Sign in"), true, () => term(pr.command("login", st.path), T(
        "已打开一个窗口。按提示在浏览器里登录，登录好回来点「重新检测」。", "A window opened. Sign in in the browser as it asks, then come back and click Check again.")));
    } else if (s.aiBackend !== pr.id || !s.aiConsent) {
      btn(T("用这个", "Use this"), true, async () => {
        this.plugin.ai.stop(); chooseAi(s, pr.id, s.aiBackend === pr.id ? s.aiModel : pr.defaultModel, true);
        await this.plugin.saveNow(); this.draw();
      });
    } else acts.createSpan({ cls: "tl-setup-inuse", text: T("正在用", "In use") });
  }
}

/**
 * A check that failed, in plain words with what to do (user 12-19: "no path in a page" told a beginner nothing).
 * The buttons under it (install, copy the command) stay.
 */
export function plainError(name: string, e: Error): string {
  const m = e.message;
  if (/ENOENT|not found|no path|找不到|cannot find|is not recognized/i.test(m))
    return T(`✗ 没在这台电脑上找到 ${name}：点「安装」，装好后点「重新检测」`, `✗ ${name} was not found on this computer: click Install, then Check again`);
  if (/timed? ?out|超时|ETIMEDOUT/i.test(m))
    return T(`✗ ${name} 太久没回话（可能正在更新）：等一会儿点「重新检测」`, `✗ ${name} took too long to answer (it may be updating): wait a little, then Check again`);
  if (/EACCES|permission|权限/i.test(m))
    return T(`✗ 没有权限运行 ${name}：用你平时的终端运行一次它，再回来点「重新检测」`, `✗ No permission to run ${name}: run it once in your usual terminal, then Check again`);
  return T(`✗ ${name} 没检测成功：可以先点「安装」或「复制命令」在终端里运行。原因：`, `✗ Checking ${name} did not work: try Install, or Copy command and run it in a terminal. Reason: `) + m.slice(0, 80);
}
