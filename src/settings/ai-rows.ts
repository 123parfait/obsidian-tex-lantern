// The AI part of the settings page's first screen (0.5.2 slimmed it): which AI (with its Check), how much AI may do,
// how a ready discussion tells you, the places without AI and the bunny. Everything else is under 高级 (ai-more.ts).
import type { AiCtx, AppCtx, ShellCtx } from "../plugin-context";
import type { AiProvider } from "../ai/provider";
import { openTerminal } from "../ai/cli/setup";
import { getProvider, listProviders } from "../ai/providers";
import { addPicker } from "./picker";
import { platform } from "../platform";
import { AiBudget, BUDGETS, BUDGET_ORDER, aiShown, chooseAi } from "./settings";
import { AiWay, aiWayOf, aiWays, chooseWay } from "./ai-way";
import { localRows } from "./local-rows";
import { LANG, T } from "../i18n";
import type { Row } from "./row";
import { aiHintText } from "../i18n/ai-errors";
import { webReady, webRows } from "./api-rows";
import { modelRow } from "./model-row";
import { offPathsRow } from "./context-rows";
import { openQuota } from "../ui/quota-card";

/** What the AI rows need from the settings page. */
export interface RowsHost { readonly ctx: AiCtx & AppCtx & Pick<ShellCtx, "paintLight">; refresh(): void }

/** The AI rows of the first screen. The first one is the heading that says what AI does here (and on a phone, what works). */
export function aiRows(tab: RowsHost): Row[] {
  const p = tab.ctx, s = p.settings;
  const save = () => { void p.saveNow(); };
  const t = s.askTrigger;
  const rows: Row[] = [!platform.cli ? { name: T("AI 补全", "AI completion"), heading: true, desc: T(`手机和平板上用不了 Claude Code / Codex，但可以用 DeepSeek、通义千问、OpenAI、Claude、Gemini 等服务的 API key：点键盘上方的 ✦（或打 ${t}），写下想要的，点发送。这里选的只管手机和平板，电脑上的选择不受影响；API key 要在这台设备上再填一次。`, `Claude Code / Codex cannot run on phones and tablets, but an API key from OpenAI, Claude, Gemini, DeepSeek, Qwen and similar services works: tap ✦ above the keyboard (or type ${t}), write what you want and send it. What you choose here is for phones and tablets only, the computer keeps its own choice; the API key has to be entered on this device once more.`) }
    : { name: T("AI 补全", "AI completion"), heading: true, desc: T(`打 ${t} 写下想要的（${t}${t.slice(-1)} 是和 AI 讨论）。用你电脑上已登录的 AI 程序（走你的订阅），或 DeepSeek、通义千问、OpenAI、Claude、Gemini 等服务的 API key。选了一个才会发送。提问时这一整篇笔记会一起发给它，里面的代码块也在内（很长的笔记发提问处前 9000 字、后 3000 字）；笔记顶部的属性除了标签默认不发。选中文字再打 ${t} 时，只发选中的那一段。发送前可以点「发送预览」看全部内容。`,
      `Type ${t} and what you want (${t}${t.slice(-1)} starts a discussion with AI). Use an AI program signed in on this computer (your subscription), or an API key from OpenAI, Claude, Gemini, DeepSeek, Qwen and similar services. Nothing is sent until you pick one. A request then takes this whole note along, code blocks too (of a very long note, 9,000 characters before and 3,000 after the place you ask at); the properties at the top stay here unless you turn them on, only tags go. With text selected, only that text goes. Preview, under the request, shows all of it before you send.`) }];
  const shown = aiShown(s), provider = shown === "off" ? undefined : getProvider(shown);
  // First one question in plain words (design baseline 1.0); the details of that way come after it
  const way = aiWayOf(s);
  const wayNames: Record<AiWay, string> = {
    cli: T("电脑上已有的 AI（Claude Code、Codex 等）", "An AI already on this computer (Claude Code, Codex…)"),
    key: T("自己的 API Key（DeepSeek、OpenAI、Gemini 等）", "Your own API key (DeepSeek, OpenAI, Gemini…)"),
    local: T("本地模型（Ollama、LM Studio）", "A local model (Ollama, LM Studio)"),
    off: T("暂时不用 AI（公式、表格和输入辅助照常）", "No AI for now (formulas, tables and typing help work the same)"),
  };
  // An AI program: which one, and its Check, on the same row (the first screen stays short)
  const cli = way === "cli" && !!provider;
  rows.push({ name: T("用哪个 AI", "Which AI"), desc: cli ? T("用这个程序自己的账号和订阅，不用填 key。点「检测」看装好、登录没有。选「暂时不用」什么都不发。", "The program uses its own account and subscription, no key. Check shows whether it is installed and signed in. “No AI for now” sends nothing.")
    : T("选一种就是同意用它；选「暂时不用」什么都不发，原来的设置会留着。", "Picking one is your yes to use it; “No AI for now” sends nothing and keeps what you had set."),
  build: st => {
    // Two pickers and up to three buttons: under the words, wrapping, never squeezing them (real-device test 12-23)
    st.settingEl.addClass("tl-ai-row");
    addPicker(st, aiWays().map(v => ({ value: v, label: wayNames[v] })), way, v => {
      p.ai.stop(); chooseWay(s, v as AiWay, () => webReady(p)); save(); tab.refresh();
    });
    if (!cli || !provider) return;
    addPicker(st, listProviders().filter(pr => !pr.http).map(pr => ({ value: pr.id, label: pr.name })), provider.id, v => {
      const pr = getProvider(v);
      p.ai.stop(); chooseAi(s, v, v === s.aiBackend ? s.aiModel : pr?.defaultModel ?? "", v === s.aiBackend ? s.aiReady : null); save(); tab.refresh();
    });
    checkButton(tab, provider, st);
  } });
  if (!provider || way === "off") return rows;
  if (way === "key") rows.push(...webRows(tab, provider));
  else if (way === "local") rows.push(...localRows(tab, provider));
  else if (provider.advanced) rows.push(modelRow(p, provider, () => p.modelList(provider), () => { /* drawn with the page */ })); // ACP: which program
  // On a computer it is in the light's menu at the bottom right, which phones and tablets do not have
  if (platform.touch) rows.push({ name: T("额度", "Quota"), desc: T("看看你的 AI 还剩多少，今天用了多少。查一次不花额度。", "What is left at your AI, and what was used today. Asking costs no quota."),
    build: st => void st.addButton(b => b.setButtonText(T("查看", "Show")).onClick(() => openQuota(p, null, () => tab.refresh()))) });
  const names: Record<AiBudget, string> = {
    local: T("纯本地：不用 AI", "Local only: no AI"),
    save: T("省额度（推荐）：你写 ;; 或点 ✦ 时才问", "Save quota (recommended): only when you write ;; or press a ✦ button"),
    balanced: T("均衡：再加上打 $ 猜公式、长算式改写、白话写数学时停久一点自动问", "Balanced: also guess formulas at $, rewrite long math, and ask after a longer pause when you describe math in words"),
    smart: T("智能优先：和均衡一样，但每天自己发的请求最多 200 次（停顿时不会自己续写）", "AI first: like Balanced, with up to 200 requests a day sent by itself (it never continues your text just because you pause)"),
  };
  const b = BUDGETS[s.aiBudget];
  rows.push({ name: T("AI 用多少", "How much AI"),
    desc: T(`${b.cap ? `这一档每天自己发的请求最多 ${b.cap} 次，到了就只用本地补全。` : ""}本地规则和你的习惯在哪一档都照常工作。`, `${b.cap ? `This mode sends at most ${b.cap} requests a day by itself, then only local suggestions are used. ` : ""}Local rules and your habits work in every mode.`),
    build: st => addPicker(st, BUDGET_ORDER.map(v => ({ value: v, label: names[v] })), s.aiBudget, v => { s.aiBudget = v as AiBudget; save(); tab.refresh(); }) });
  rows.push(offPathsRow(tab));
  rows.push({ name: T("小兔动画", "Bunny animation"),
    desc: T("讨论框里提着灯的小兔：AI 思考时提灯等待，摘选时跟着被照到的那一句。关掉后只在角落留一张静止的小图，摘选的按键和高亮完全一样；系统设了「减少动态效果」时也是这样。",
      "The bunny with the lantern in discussion boxes: it waits with its lantern while AI thinks and follows the lit sentence while you pick. Off: only a still picture stays in the corner; picking keys and the highlight stay exactly the same. The same when your system reduces motion."),
    build: st => void st.addToggle(x => x.setValue(s.aiPet).onChange(v => { s.aiPet = v; save(); })) });
  return rows;
}

/**
 * The Check button of a program on this computer, on the "Which AI" row: is it installed and signed in (Install / Sign in /
 * Update), then one real short answer, which says how long it took (this replaced the separate speed test).
 */
function checkButton(tab: RowsHost, provider: AiProvider, status: Parameters<NonNullable<Row["build"]>>[0]) {
  const p = tab.ctx, s = p.settings;
  const save = () => { void p.saveNow(); };
  // Each Check puts its own buttons: the ones of the Check before go first (real-device test 12-23: two Updates)
  let made: HTMLElement[] = [];
  const add = (text: string, cta: boolean, run: () => void) => status.addButton(b => { b.setButtonText(text).onClick(run); if (cta) b.setCta(); made.push(b.buttonEl); });
  const actions = (exe: string | null, signedIn: boolean | null) => {
    made.forEach(e => e.remove()); made = [];
    if (!exe) add(T("安装", "Install"), true, () => openTerminal(provider.command("install", null), LANG === "zh"));
    else if (signedIn === false) add(T("登录", "Sign in"), true, () => openTerminal(provider.command("login", exe), LANG === "zh"));
    if (exe) add(T("更新", "Update"), false, () => openTerminal(provider.command("update", exe), LANG === "zh"));
  };
  status.addButton(b => b.setButtonText(T("检测", "Check")).onClick(async () => {
    b.setDisabled(true); status.setDesc(T("检测中…", "Checking…"));
    try {
      const st = await (provider.inspectFor ? provider.inspectFor(s.aiCommand, s.aiModel) : provider.inspect(s.aiCommand));
      if (!st.path) status.setDesc(T(`没找到 ${provider.name}。点「安装」会打开一个窗口运行官方安装命令：`, `${provider.name} not found. Install opens a window running the official command: `) + provider.installCommand);
      else status.setDesc(`✓ ${st.path} (${st.version ?? "?"})` + (st.signedIn === false ? T("，但还没登录，点「登录」", " — not signed in, click Sign in") : st.signedIn ? T("，已登录", " — signed in") : ""));
      actions(st.path, st.signedIn);
      s.aiReady = !!st.path && st.signedIn !== false; save();
      if (st.path) await p.refreshModels(provider, st.path, st.version);
      const found = status.descEl.getText();
      // Found and signed in: one real short answer shows how long it takes, which model it really uses, and whether
      // it works at all (a too-old Codex looks fine to the version check but cannot use its model)
      if (st.path && st.signedIn !== false) {
        status.setDesc(found + T("。正在让它回答一句…（会用一点点额度）", ". Asking it for one short answer… (uses a tiny bit of quota)"));
        status.setDesc(found + await answerCheck(p, provider));
      }
      void p.checkAiNow(); // the small ⚠ next to the status light follows
    } catch (e) { status.setDesc("✗ " + (e as Error).message); }
    b.setDisabled(false);
  }));
}

/** One real short answer (the Check button): how long it took and the model it used, or what is wrong, in plain words. */
async function answerCheck(p: AiCtx, provider: AiProvider): Promise<string> {
  const s = p.settings, t0 = Date.now();
  let model = "";
  try {
    await p.ai.ask("Reply with exactly: OK", { kind: "test", timeoutMs: 40000, check: true, onModel: m => { model = m; } });
    const entry = s.aiModels[provider.id];
    if (model && entry) { entry.actual = model; void p.saveNow(); }
    const sec = ((Date.now() - t0) / 1000).toFixed(1);
    return T(`。回答一句用了 ${sec} 秒${model ? `，用的模型是 ${model}` : ""}`, `. One answer took ${sec} s${model ? `, model ${model}` : ""}`);
  } catch (e) {
    const m = (e as Error).message;
    if (m === "MODEL_UNAVAILABLE") return T("。但它用不了自己的模型，多半是版本太旧：点右边的「更新」，或在「高级」里换一个模型", ". But it cannot use its model, most likely it is out of date: click Update, or pick another model under Advanced");
    return T("。但回答时出错了：", ". But answering failed: ") + aiHintText(m).replace(/^⚠\s*/, "");
  }
}
