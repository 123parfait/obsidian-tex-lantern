import { Notice } from "obsidian";
import type { AiCtx, ShellCtx } from "../plugin-context";
import { LANG, T } from "../i18n";
import { openTerminal } from "../ai/cli/setup";
import { problemText } from "../ai/health";
import { lampDot } from "../editor/lamps";
import { lanternMark } from "../editor/talk-pet";
import { openLightMenu, quotaNow } from "./light-menu";
import { closeQuota } from "./quota-card";

/** How long the light stays green for an answer in another note (ms); longer while you point at it. */
const LIT_MS = 8000;

interface Lit { words: string; go: () => void; stay?: string; /** It is at work still: purple, as beside a line; green = it is ready. */ busy?: boolean }

/** Small light in the status bar, the same lantern as at the start of an empty line: a click opens its menu
 *  (ui/light-menu.ts). Next to it, a small ⚠ only when the AI needs a fix.
 *  Lit green for a few seconds (a click goes straight to the answer then) when an answer is ready in a note you do not see (services/ready-light.ts). */
export function addStatusLight(plugin: AiCtx & ShellCtx) {
  const light = plugin.addStatusBarItem();
  light.addClass("tl-light", "mod-clickable");
  light.setAttr("aria-haspopup", "menu");
  const warn = plugin.addStatusBarItem();
  warn.addClass("tl-ai-warn", "mod-clickable");
  let lit: Lit & { timer: number } | null = null;
  /** What stays until you click it, and is there again when a shorter word is over. */
  let kept: Lit | null = null;
  /** An answer that came while TeX Lantern was paused: the light says so once it is on again. */
  let held: Lit | null = null;
  const out = () => { if (light.matches(":hover") && lit) { lit.timer = window.setTimeout(out, 1000); return; } lit = null; paint(); };
  const said = () => { const q = quotaNow(plugin); return (plugin.settings.enabled ? "TeX Lantern" : T("TeX Lantern（已暂停）", "TeX Lantern (paused)")) + (q ? T(`，${q}`, `, ${q}`) : ""); };
  plugin.registerDomEvent(light, "pointerenter", () => { if (!lit) light.setAttr("aria-label", said()); });
  const paint = () => {
    if (held && plugin.settings.enabled) { const h = held; held = null; lightUp(h.words, h.go, h.stay, h.busy); return; }
    if (!lit && kept && plugin.settings.enabled) lit = { ...kept, timer: 0 };
    if (!plugin.settings.enabled && lit) { held = lit; kept = null; window.clearTimeout(lit.timer); lit = null; }
    light.toggleClass("is-answer", !!lit && !lit.busy);
    light.toggleClass("is-busy", !!lit?.busy);
    light.toggleClass("is-off", !plugin.settings.enabled);
    if (lit) { light.empty(); light.appendChild(lampDot(lit.busy ? "think" : "fresh")); light.appendText(lit.stay ?? "TeX"); light.setAttr("aria-label", lit.words); return; }
    light.empty();
    lanternMark(light.createSpan({ cls: "tl-light-icon" }));
    light.appendText("TeX");
    light.setAttr("aria-label", said());
    const p = plugin.aiProblem;
    warn.toggleClass("is-hidden", !p);
    if (p) {
      const t = problemText(p, T);
      warn.setText("⚠ AI");
      warn.setAttr("aria-label", `${t.reason}。${t.fix}`.replace("。", T("。", ". ")));
    }
  };
  const lightUp = (words: string, go: () => void, stay?: string, busy?: boolean): (() => void) => {
    const mine = (l: Lit | null) => l?.go === go, over = () => { if (mine(kept)) kept = null; if (mine(held)) held = null; if (mine(lit)) { window.clearTimeout(lit!.timer); lit = null; paint(); } };
    if (!plugin.settings.enabled) { held = { words, go, stay, busy }; return over; }
    if (lit) window.clearTimeout(lit.timer);
    if (stay) kept = { words, go, stay, busy };
    lit = { words, go, stay, busy, timer: stay ? 0 : window.setTimeout(out, LIT_MS) };
    paint();
    return over;
  };
  paint();
  plugin.paintLight = paint;
  plugin.lightUp = lightUp;
  plugin.register(() => { if (lit) window.clearTimeout(lit.timer); closeQuota(); });
  const pause = () => { void plugin.switchOn(!plugin.settings.enabled); };
  // The click leaves the keys where they are: you write on after the menu (and the line you are on gets its lantern back)
  plugin.registerDomEvent(light, "mousedown", e => { e.preventDefault(); });
  light.onClickEvent(() => {
    if (lit) { const { go, timer, stay } = lit; window.clearTimeout(timer); lit = null; if (stay) kept = null; paint(); go(); return; }
    openLightMenu(plugin, light, pause);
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
