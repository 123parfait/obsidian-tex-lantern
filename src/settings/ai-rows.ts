// The AI part of the settings page's first screen (0.5.2 slimmed it): which AI (with its Check), how much AI may do,
// how a ready discussion tells you, the places without AI and the bunny. Everything else is under 高级 (ai-more.ts).
import type { AiCtx, AppCtx } from "../plugin-context";
import type { AiProvider } from "../ai/provider";
import { openTerminal } from "../ai/cli/setup";
import { getProvider, listProviders } from "../ai/providers";
import { addPicker } from "./picker";
import { platform } from "../platform";
import { AiBudget, BUDGETS, BUDGET_ORDER, ReadyTell, aiOff, aiShown, chooseAi } from "./settings";
import { KEYS, LANG, T } from "../i18n";
import type { Row } from "./row";
import { aiHintText } from "../services/ai-errors";
import { webReady, webRows } from "./api-rows";
import { API_PRESETS, presetOf } from "../ai/providers/openai";
import { modelRow } from "./model-row";
import { offPathsRow } from "./context-rows";

/** What the AI rows need from the settings page. */
export interface RowsHost { readonly ctx: AiCtx & AppCtx; refresh(): void }

/** The AI rows of the first screen. The first one is the heading that says what AI does here (and on a phone, what works). */
export function aiRows(tab: RowsHost): Row[] {
  const p = tab.ctx, s = p.settings;
  const save = () => { void p.saveNow(); };
  const t = s.askTrigger;
  const rows: Row[] = [!platform.cli ? { name: T("AI 补全", "AI completion"), heading: true, desc: T(`手机和平板上用不了 Claude Code / Codex，但可以用 DeepSeek、通义千问、OpenAI、Claude、Gemini 等服务的 API key：打 ${t} 写下想要的，再点「✓ 发给 AI」。这里选的只管手机和平板，电脑上的选择不受影响；API key 要在这台设备上再填一次。`, `Claude Code / Codex cannot run on phones and tablets, but an API key from OpenAI, Claude, Gemini, DeepSeek, Qwen and similar services works: type ${t} and what you want, then tap “✓ Ask AI”. What you choose here is for phones and tablets only, the computer keeps its own choice; the API key has to be entered on this device once more.`) }
    : { name: T("AI 补全", "AI completion"), heading: true, desc: T(`打 ${t} 写下想要的（${t}${t.slice(-1)} 是和 AI 讨论），或按 ${KEYS.ai}。用你电脑上已登录的 AI 程序（走你的订阅），或 DeepSeek、通义千问、OpenAI、Claude、Gemini 等服务的 API key。选了一个才会发送；附近的一小段笔记会发给它，代码块和属性区不会。`,
      `Type ${t} and what you want (${t}${t.slice(-1)} starts a discussion with AI), or press ${KEYS.ai}. Use an AI program signed in on this computer (your subscription), or an API key from OpenAI, Claude, Gemini, DeepSeek, Qwen and similar services. Nothing is sent until you pick one; then a short part of the note near the request goes to it, never code blocks or properties.`) }];
  const shown = aiShown(s), provider = shown === "off" ? undefined : getProvider(shown);
  rows.push({ name: T("用哪个 AI", "Which AI"), desc: provider?.http ? "" : T("选一个就是同意用它；选「关」什么都不发，原来选的会留着。", "Picking one is your yes to use it; Off sends nothing and keeps what you had chosen."), build: use => {
    // Only the AIs that can work here (no programs on a phone), plus Off
    addPicker(use, [...listProviders().map(pr => ({ value: pr.id, label: pr.name })), { value: "off", label: T("关", "Off") }],
      shown, v => {
        p.ai.stop();
        if (v === "off") aiOff(s);
        else {
          const pr = getProvider(v), same = v === s.aiBackend;
          if (pr?.http) {
            if (!same && !s.aiBaseUrl) s.aiBaseUrl = API_PRESETS[0].base; // start from a ready-made service
            chooseAi(s, v, same ? s.aiModel : presetOf(s.aiBaseUrl)?.models[0] ?? "", webReady(p));
          } else chooseAi(s, v, same ? s.aiModel : pr?.defaultModel ?? "", same ? s.aiReady : null);
        }
        void save(); tab.refresh();
      });
    if (provider && !provider.http) checkButton(tab, provider, use);
  } });
  if (!provider) return rows;
  if (provider.http) rows.push(...webRows(tab, provider));
  else if (provider.advanced) rows.push(modelRow(p, provider, () => p.modelList(provider), () => { /* drawn with the page */ })); // ACP: which program
  const names: Record<AiBudget, string> = {
    local: T("纯本地：不用 AI", "Local only: no AI"),
    save: T("省额度（推荐）：你按 AI 键或写 ;; 时才问", "Save quota (recommended): only when you press the AI key or write ;;"),
    balanced: T("均衡：再加上打 $ 猜公式、长算式改写、白话写数学时停久一点自动问", "Balanced: also guess formulas at $, rewrite long math, and ask after a longer pause when you describe math in words"),
    smart: T("智能优先：和均衡一样，但每天自己发的请求最多 200 次（停顿时不会自己续写）", "AI first: like Balanced, with up to 200 requests a day sent by itself (it never continues your text just because you pause)"),
  };
  const b = BUDGETS[s.aiBudget];
  rows.push({ name: T("AI 用多少", "How much AI"),
    desc: T(`${b.cap ? `这一档每天自己发的请求最多 ${b.cap} 次，到了就只用本地补全。` : ""}本地规则和你的习惯在哪一档都照常工作。`, `${b.cap ? `This mode sends at most ${b.cap} requests a day by itself, then only local suggestions are used. ` : ""}Local rules and your habits work in every mode.`),
    build: st => addPicker(st, BUDGET_ORDER.map(v => ({ value: v, label: names[v] })), s.aiBudget, v => { s.aiBudget = v as AiBudget; save(); tab.refresh(); }) });
  const tells: Record<ReadyTell, string> = {
    panel: T("气泡 + 并排面板（推荐）", "Bubble + side-by-side panel (recommended)"),
    mark: T("只在那一行末尾标 ✓", "Only a ✓ at the end of its line"),
    none: T("不提醒，回到那里再看", "No reminder: see it when you go back there"),
  };
  rows.push({ name: T("讨论好了怎么告诉你", "When a discussion is ready"),
    desc: T(`${t}${t.slice(-1)} 的回答写好时：编辑器边上出现「N 个讨论好了 · ${KEYS.ai}」，按一下在下半屏并排看，插入时光标不动。`, `When a ${t}${t.slice(-1)} answer is written: “N ready · ${KEYS.ai}” shows at the edge of the editor; press it to read them side by side below, and insert without moving your cursor.`),
    build: st => addPicker(st, (Object.keys(tells) as ReadyTell[]).map(v => ({ value: v, label: tells[v] })), s.readyTell, v => { s.readyTell = v as ReadyTell; save(); }) });
  rows.push(offPathsRow(tab));
  rows.push({ name: T("提灯小兔", "Lantern bunny"),
    desc: T("讨论框里提着灯的小兔：挑句子时跟着亮着的那一句，AI 在写时在角落踏步。关掉后挑句子的按键和高亮完全一样；系统设了「减少动态效果」时它也不出现。",
      "The bunny with the lantern in discussion boxes: it follows the lit sentence while you pick, and steps in its corner while AI writes. Off: picking keys and the highlight stay exactly the same; it also stays away when your system reduces motion."),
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
  const actions = (exe: string | null, signedIn: boolean | null) => {
    if (!exe) status.addButton(b => b.setButtonText(T("安装", "Install")).setCta().onClick(() => openTerminal(provider.command("install", null), LANG === "zh")));
    else if (signedIn === false) status.addButton(b => b.setButtonText(T("登录", "Sign in")).setCta().onClick(() => openTerminal(provider.command("login", exe), LANG === "zh")));
    if (exe) status.addButton(b => b.setButtonText(T("更新", "Update")).onClick(() => openTerminal(provider.command("update", exe), LANG === "zh")));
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
