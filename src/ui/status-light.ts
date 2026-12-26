import { localThisWeek } from "../ai/usage";
import { Notice } from "obsidian";
import type { AiCtx, ShellCtx } from "../plugin-context";
import { LANG, T } from "../i18n";
import { openTerminal } from "../ai/cli/setup";
import { problemText } from "../ai/health";
import { lampDot } from "../editor/lamps";

/** How long the light stays green for an answer in another note (ms); longer while you point at it. */
const LIT_MS = 8000;

/** Small light in the status bar: click to pause / resume suggestions. Next to it, a small ⚠ only when the AI needs a fix.
 *  Lit green for a few seconds when an answer is ready in a note you do not see (services/ready-light.ts). */
export function addStatusLight(plugin: AiCtx & ShellCtx) {
  const light = plugin.addStatusBarItem();
  light.addClass("tl-light", "mod-clickable");
  const warn = plugin.addStatusBarItem();
  warn.addClass("tl-ai-warn", "mod-clickable");
  let lit: { words: string; go: () => void; timer: number } | null = null;
  const out = () => { if (light.matches(":hover") && lit) { lit.timer = window.setTimeout(out, 1000); return; } lit = null; paint(); };
  const paint = () => {
    light.toggleClass("is-answer", !!lit);
    if (lit) { light.empty(); light.appendChild(lampDot("fresh")); light.appendText("TeX"); light.setAttr("aria-label", lit.words); return; }
    light.setText(plugin.settings.enabled ? "✦ TeX" : "✧ TeX");
    light.toggleClass("is-off", !plugin.settings.enabled);
    // What it wrote for you locally this week, with no AI (user 12-19: the local part should be seen)
    const local = localThisWeek(plugin.ai.usage.days());
    const week = local ? T(` · 这周本地帮你写了 ${local} 处，不花 AI`, ` · wrote ${local} thing${local === 1 ? "" : "s"} for you locally this week, no AI`) : "";
    light.setAttr("aria-label", (plugin.settings.enabled ? T("TeX Lantern 提示中，点一下暂停", "TeX Lantern on — click to pause") : T("TeX Lantern 已暂停，点一下继续", "TeX Lantern paused — click to resume")) + week);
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
  plugin.lightUp = (words, go) => {
    if (lit) window.clearTimeout(lit.timer);
    lit = { words, go, timer: window.setTimeout(out, LIT_MS) };
    paint();
  };
  plugin.register(() => { if (lit) window.clearTimeout(lit.timer); });
  plugin.registerDomEvent(light, "mouseenter", () => { if (!lit) paint(); }); // the count of the week is fresh when you point at it
  light.onClickEvent(async () => {
    if (lit) { const { go, timer } = lit; window.clearTimeout(timer); lit = null; paint(); go(); return; }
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
