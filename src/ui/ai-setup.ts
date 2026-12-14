// First-run AI setup: check Claude Code and Codex, show what to do for each
// (install / sign in / use it), or skip and do it later in the settings. Shown once; reopen from settings or the palette.
import { Modal, Notice } from "obsidian";
import type { AiCtx, AppCtx } from "../plugin-context";
import { openTerminal } from "../ai/cli/setup";
import type { AiProvider, ToolState } from "../ai/provider";
import { listProviders } from "../ai/providers";
import { KEYS, LANG, T } from "../i18n";
import { chooseAi, noteCheck } from "../settings/settings";

type State = ToolState | "checking" | Error;

export class AiSetupModal extends Modal {
  private states: Record<string, State> = {};
  private hint = "";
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
    const providers = listProviders().filter(pr => !pr.http); // a web API is set up in the settings (address + key)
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
    el.createEl("p", { cls: "tl-setup-why", text: T(
      `TeX Lantern 平时的提示不需要 AI。AI 是加分项：按 ${KEYS.ai} 可以续写一句，或者把“x 的平方除以 2”这样的白话变成公式。它可以用你电脑上的 Claude Code 或 Codex，走你自己的订阅，不需要 API key。装好、登录以后点「用这个」才会开启；跳过的话 AI 保持关闭，不会发送任何内容。`,
      `TeX Lantern's hints work without AI. AI is a bonus: press ${KEYS.ai} to continue a sentence or turn plain words like “x squared over 2” into a formula. It can use Claude Code or Codex on your computer with your own subscription, no API key. Once one is installed and signed in, click “Use this” to turn it on; if you skip, AI stays off and nothing is sent.`) });
    for (const pr of listProviders().filter(x => !x.http)) this.row(el, pr);
    el.createEl("p", { cls: "tl-setup-hint", text: T(
      "没有 Claude Code 或 Codex？也可以用 DeepSeek、通义千问、Kimi、智谱这些服务的 API key：在 设置 → TeX Lantern → AI 补全 的「用哪个」里选「兼容 OpenAI 的接口」，再填 key。按用量从你在那家的余额里扣。",
      "No Claude Code or Codex? You can also use an API key from DeepSeek, Qwen, Kimi, Zhipu and similar services: under Settings → TeX Lantern → AI completion, pick “OpenAI-compatible API” in “Use”, then paste the key. It is billed from your balance with that service.") });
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

  private row(el: HTMLElement, pr: AiProvider) {
    const s = this.plugin.settings, st = this.states[pr.id];
    const row = el.createDiv({ cls: "tl-setup-tool" + (s.aiBackend === pr.id ? " is-chosen" : "") });
    const info = row.createDiv({ cls: "tl-setup-info" });
    info.createDiv({ cls: "tl-setup-name", text: pr.name });
    const sub = st === "checking" || !st ? T("检测中…（会发一个很小的测试请求）", "Checking… (one tiny test request)")
      : st instanceof Error ? "✗ " + st.message.slice(0, 120)
      : !st.path ? T("还没安装", "Not installed")
      : `v${st.version ?? "?"} · ` + (st.signedIn ? T("✓ 已就绪", "✓ Ready") : T("还没登录", "Not signed in"));
    info.createDiv({ cls: "tl-setup-sub" + (this.ready(st) ? " is-ok" : ""), text: sub });
    if (!st || st === "checking" || st instanceof Error) return;
    const acts = row.createDiv({ cls: "tl-setup-acts" });
    const btn = (text: string, primary: boolean, run: () => void | Promise<void>) => {
      const b = acts.createEl("button", { text, cls: primary ? "mod-cta" : "" });
      b.onclick = () => { void run(); };
    };
    const term = (cmd: string, hint: string) => { openTerminal(cmd, LANG === "zh"); this.hint = hint; this.draw(); };
    const copy = (cmd: string) => { void navigator.clipboard.writeText(cmd); new Notice(T("已复制：", "Copied: ") + cmd); };
    if (!st.path) {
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
