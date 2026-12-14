import { Notice } from "obsidian";
import type { AiCtx, ShellCtx } from "../plugin-context";
import { LANG, T } from "../i18n";
import { openTerminal } from "../ai/cli/setup";
import { problemText } from "../services/ai-health";

/** Small light in the status bar: click to pause / resume suggestions. Next to it, a small ⚠ only when the AI needs a fix. */
export function addStatusLight(plugin: AiCtx & ShellCtx) {
  const light = plugin.addStatusBarItem();
  light.addClass("tl-light", "mod-clickable");
  const warn = plugin.addStatusBarItem();
  warn.addClass("tl-ai-warn", "mod-clickable");
  const paint = () => {
    light.setText(plugin.settings.enabled ? "✦ TeX" : "✧ TeX");
    light.toggleClass("is-off", !plugin.settings.enabled);
    light.setAttr("aria-label", plugin.settings.enabled ? T("TeX Lantern 提示中，点一下暂停", "TeX Lantern on — click to pause") : T("TeX Lantern 已暂停，点一下继续", "TeX Lantern paused — click to resume"));
    const p = plugin.aiProblem;
    warn.toggleClass("is-hidden", !p);
    if (p) {
      const t = problemText(p, T);
      warn.setText("⚠ AI");
      warn.setAttr("aria-label", `${t.reason}。${t.fix}`.replace("。", T("。", ". ")));
    }
  };
  paint();
  plugin.paintLight = paint;
  light.onClickEvent(async () => {
    plugin.settings.enabled = !plugin.settings.enabled;
    await plugin.saveNow();
    paint();
  });
  // One click: check again first (it may be fixed already, e.g. after installing), then fix what is still wrong
  warn.onClickEvent(async () => {
    const was = plugin.aiProblem;
    if (was?.provider.http) { new Notice(problemText(was, T).fix, 8000); return; } // a web API is fixed in the settings
    // Too old shows only in a real answer (a version check cannot tell): update, then the next request shows if it works
    if (was?.kind === "too-old") {
      openTerminal(was.provider.command("update", null), LANG === "zh");
      plugin.aiProblem = null; paint();
      new Notice(T("更新好之后，再用一次 AI，或在设置里点「检测」确认", "When the update is done, use AI again or click Check in the settings to confirm"), 8000);
      return;
    }
    const p = await plugin.checkAiNow();
    if (!p) { new Notice(T("AI 又能用了", "AI works again")); return; }
    if (p.kind === "missing") openTerminal(p.provider.command("install", null), LANG === "zh");
    else if (p.kind === "signed-out") openTerminal(p.provider.command("login", p.exe), LANG === "zh");
    else {
      plugin.settings.aiModel = p.provider.defaultModel;
      plugin.aiService.stop();
      await plugin.saveNow();
      new Notice(T(`已换成默认模型${p.provider.defaultModel ? "：" + p.provider.defaultModel : ""}`, `Switched to the default model${p.provider.defaultModel ? ": " + p.provider.defaultModel : ""}`));
      await plugin.checkAiNow();
      return;
    }
    new Notice(T("弄好之后，再点一下右下角的 ⚠ AI 确认", "When it is done, click ⚠ AI at the bottom right again to confirm"), 8000);
  });
}
