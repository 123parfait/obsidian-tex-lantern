// The AI part of the settings page (split from tab.ts): which AI, the yes, Claude Code / Codex or a web API with a key,
// the model, how much AI may do and today's numbers.
import type { AiCtx, AppCtx } from "../plugin-context";
import type { AiProvider } from "../ai/provider";
import { openTerminal } from "../ai/cli/setup";
import { getProvider, listProviders } from "../ai/providers";
import { addPicker } from "./picker";
import { platform } from "../platform";
import { AiSetupModal } from "../ui/ai-setup";
import { AiBudget, BUDGETS, BUDGET_ORDER, PARALLEL_API_MAX, PARALLEL_CLI_MAX, capOf, chooseAi, parallelFor, triggerProblem } from "./settings";
import { limitsFor } from "../tasks/types";
import { usageLines } from "./usage-text";
import { KEYS, LANG, T, withKeys } from "../i18n";
import type { Row } from "./row";
import { aiErrorText, aiHintText } from "../services/ai-errors";
import { webReady, webRows } from "./api-rows";
import { API_PRESETS, presetOf } from "../ai/providers/openai";
import { modelRow } from "./model-row";
import { contextRows } from "./context-rows";

/** What the AI rows need from the settings page. */
export interface RowsHost { readonly ctx: AiCtx & AppCtx; refresh(): void }

/** AI: which one, the yes, check / key, model, speed test, ;; and taught rules; then how much AI may do. */
export function aiRows(tab: RowsHost): Row[] {
  const p = tab.ctx, s = p.settings;
  const save = () => { void p.saveNow(); };
  // Phones and tablets: no program can be started there, so only a web service with your own API key; the choice
  // made here is this kind of device's own (the computer keeps its own, see settings/device.ts)
  const rows: Row[] = [!platform.cli ? { name: T("AI 补全", "AI completion"), heading: true, desc: T(`手机和平板上用不了 Claude Code / Codex，但可以用 DeepSeek、通义千问、OpenAI、Claude、Gemini 等服务的 API key：打 ${s.askTrigger} 写下想要的，再点「✓ 发给 AI」。这里选的只管手机和平板，电脑上的选择不受影响；API key 要在这台设备上再填一次。`, `Claude Code / Codex cannot run on phones and tablets, but an API key from OpenAI, Claude, Gemini, DeepSeek, Qwen and similar services works: type ${s.askTrigger} and what you want, then tap “✓ Ask AI”. What you choose here is for phones and tablets only, the computer keeps its own choice; the API key has to be entered on this device once more.`) } : { name: T("AI 补全", "AI completion"), heading: true, desc: T(`按 ${KEYS.ai}（可在上面的“按键”里改），AI 会续写一句，或者把光标前的白话（如“x 的平方除以 2”）变成公式。可以用你电脑上已登录的 Claude Code 或 Codex（走你的订阅），也可以用 DeepSeek、通义千问、OpenAI、Claude、Gemini 等服务的 API key。`, `Press ${KEYS.ai} (change it under Keys above): AI continues your sentence, or turns plain words before the cursor (like “x squared over 2”) into a formula. Use the Claude Code or Codex signed in on this computer (your subscription), or an API key from OpenAI, Claude, Gemini, DeepSeek, Qwen and similar services.`) }];
  rows.push({ name: T("用哪个", "Use"), build: use => {
    addPicker(use, [...listProviders().map(pr => ({ value: pr.id, label: pr.name })), { value: "off", label: T("关闭 AI", "AI off") }],
      s.aiBackend, v => {
        p.ai.stop();
        const pr = getProvider(v);
        if (pr?.http) {
          if (v !== s.aiBackend && !s.aiBaseUrl) s.aiBaseUrl = API_PRESETS[0].base; // start from a ready-made service
          chooseAi(s, v, v === s.aiBackend ? s.aiModel : presetOf(s.aiBaseUrl)?.models[0] ?? "", webReady(p));
        } else chooseAi(s, v, pr?.defaultModel ?? "", v === s.aiBackend ? s.aiReady : null);
        void save(); tab.refresh();
      });
    if (platform.cli) use.addButton(b => b.setButtonText(T("AI 引导", "AI setup")).onClick(() => new AiSetupModal(p, () => tab.refresh()).open()));
  } });
  const provider = getProvider(s.aiBackend);
  if (!provider) return rows;
  // Finding a signed-in AI never turns it on: only this switch (or picking one above / "Use this") does
  rows.push({ name: T("允许 TeX Lantern 用 AI", "Let TeX Lantern use AI"),
    desc: T("打开后 AI 才会工作：会把光标附近的一小段文字发给上面选的 AI，用你的订阅额度或 API 余额（AI 能做哪些事看下面的模式）。代码块、行内代码和属性区里的内容不会被自动发送。关着时不会发送任何内容。",
      "AI works only when this is on: a short piece of text near the cursor goes to the AI chosen above, using your subscription or API balance (what AI may do is set by the mode below). Code blocks, inline code and properties are never sent by themselves. When off, nothing is sent."),
    build: st => void st.addToggle(t => t.setValue(s.aiConsent).onChange(v => { s.aiConsent = v; save(); })) });
  rows.push(...(provider.http ? webRows(tab, provider) : cliRows(tab, provider)));
  rows.push({ name: T("测试速度", "Speed test"), desc: T("发一个真实的补全请求，看要等几秒", "Send a real request and see how long it takes"), build: test => {
    test.addButton(b => b.setButtonText(T("测试", "Test")).onClick(async () => {
      b.setDisabled(true); test.setDesc(provider.http ? T("请求中…", "Requesting…") : T("请求中…（第一次要启动程序，会慢一点）", "Requesting… (the first one starts the program, a bit slower)"));
      const t0 = Date.now();
      try {
        const a = await p.ai.ask('Reply with ONLY: {"replace": 0, "insert": "\\frac{1}{2}", "hint": "分数"}', { kind: "test" });
        const t1 = (Date.now() - t0) / 1000;
        const t2s = Date.now();
        await p.ai.ask('Reply with ONLY: {"replace": 0, "insert": "x^2", "hint": "平方"}', { kind: "test" });
        test.setDesc(T(`✓ 第一次 ${t1.toFixed(1)} 秒，之后 ${((Date.now() - t2s) / 1000).toFixed(1)} 秒。回复：`, `✓ first ${t1.toFixed(1)} s, then ${((Date.now() - t2s) / 1000).toFixed(1)} s. Reply: `) + a.slice(0, 80));
      } catch (e) {
        const m = (e as Error).message;
        test.setDesc(m === "NOT_SIGNED_IN" ? T("✗ 还没登录，先点上面的「检测」再「登录」", "✗ Not signed in: click Check above, then Sign in") : "✗ " + aiErrorText(m).replace(/^TeX Lantern[^：:]*[：:]\s*/, ""));
      }
      b.setDisabled(false);
    }));
  } });
  rows.push({ name: T("让 AI 写的开头", "Start of a request to AI"), desc: withKeys(T(`打 ${s.askTrigger} 再写想要的东西（比如 ${s.askTrigger}三阶矩阵、${s.askTrigger}对上式求导），按 Tab。本地会的直接给，不会的才问 AI。多打一个（${s.askTrigger}${s.askTrigger.slice(-1)}）是深度分析：AI 多想一会儿，只在按 Tab 时发出。选中文字再打它，就是改这段文字`, `Type ${s.askTrigger} then what you want (like ${s.askTrigger}3x3 matrix or ${s.askTrigger}derivative of the formula above) and press Tab. What TeX Lantern knows comes right away; only the rest goes to AI. One more sign (${s.askTrigger}${s.askTrigger.slice(-1)}) is a deep request: AI thinks longer, sent only by Tab. Typed on selected text, it changes that text`)),
    build: st => {
      const desc = st.descEl.textContent ?? "";
      st.addText(t => t.setValue(s.askTrigger).onChange(v => {
        const bad = triggerProblem(v.trim());
        st.setDesc(bad ? "✗ " + T(bad[0], bad[1]) : desc);
        if (!bad) { s.askTrigger = v.trim(); save(); }
      }));
    } });
  rows.push({ name: T("你教的规则", "Rules you taught"), desc: s.aiRules.length ? s.aiRules.map(r => "· " + r).join("\n") : withKeys(T(`还没有。打 ${s.askTrigger}以后电角度用 θ 再按 Tab，就能教它一条`, `None yet. Type ${s.askTrigger}from now on write vectors in bold and press Tab to teach one`)), cls: "tl-usage",
    build: st => { if (s.aiRules.length) st.addButton(b => b.setButtonText(T("全部忘掉", "Forget all")).onClick(() => { s.aiRules = []; save(); tab.refresh(); })); } });
  return [...rows, ...contextRows(tab), ...budgetRows(tab)];
}

/** How much AI may do (four modes) and today's numbers. */
function budgetRows(tab: RowsHost): Row[] {
  const p = tab.ctx, s = p.settings;
  const save = () => { void p.saveNow(); };
  const names: Record<AiBudget, string> = {
    local: T("纯本地：不用 AI", "Local only: no AI"),
    save: T("省额度（推荐）：你按 AI 键或写 ;; 时才问", "Save quota (recommended): only when you press the AI key or write ;;"),
    balanced: T("均衡：再加上打 $ 猜公式、长算式改写、白话写数学时停久一点自动问", "Balanced: also guess formulas at $, rewrite long math, and ask after a longer pause when you describe math in words"),
    smart: T("智能优先：和均衡一样，但每天自己发的请求最多 200 次（停顿时不会自己续写）", "AI first: like Balanced, with up to 200 requests a day sent by itself (it never continues your text just because you pause)"),
  };
  const b = BUDGETS[s.aiBudget];
  const rows: Row[] = [{ name: T("AI 用多少", "How much AI"), heading: true }];
  rows.push({ name: T("模式", "Mode"),
    desc: T(`模式只决定 AI 能做哪些事，不打开上面的“允许 TeX Lantern 用 AI”，哪一档都不会发送内容。${b.cap ? `这一档每天自己发的请求最多 ${b.cap} 次，到了就只用本地补全。` : ""}本地规则和你的习惯在哪一档都照常工作。`,
      `The mode only decides what AI may do; nothing is sent in any mode unless “Let TeX Lantern use AI” above is on.${b.cap ? ` This mode sends at most ${b.cap} requests a day by itself, then only local suggestions are used.` : ""} Local rules and your habits work in every mode.`),
    build: st => addPicker(st, BUDGET_ORDER.map(v => ({ value: v, label: names[v] })), s.aiBudget, v => { s.aiBudget = v as AiBudget; save(); tab.refresh(); }) });
  if (b.cap) rows.push({ name: T("每天自己发的请求不设上限", "No daily cap on requests sent by itself"),
    desc: T(`默认每天最多 ${b.cap} 次，到了就只用本地补全。打开后不限次数，额度用得更快。你自己按 Tab 发的请求本来就不计数。`, `By default at most ${b.cap} a day, then only local suggestions. Turned on, there is no limit and quota goes faster. Requests you send with Tab never counted.`),
    build: st => void st.addToggle(x => x.setValue(s.aiNoCap).onChange(v => { s.aiNoCap = v; save(); tab.refresh(); })) });
  if (s.aiBackend !== "off" && s.aiBudget !== "local") rows.push(parallelRow(tab), { name: T("提灯小兔", "Lantern bunny"),
    desc: T("讨论框里提着灯的小兔：你用按键挑句子时它跟着亮着的那一句，AI 在写时它在角落踏步。关掉后只是不显示它，挑句子的按键和高亮完全一样。系统设了「减少动态效果」时它也不出现。",
      "The bunny with the lantern in the discussion boxes: it follows the lit sentence while you pick with the keys, and steps in its corner while AI writes. Switched off, it is just not shown: the picking keys and the highlight stay exactly the same. It also stays away when your system is set to reduce motion."),
    build: st => void st.addToggle(x => x.setValue(s.aiPet).onChange(v => { s.aiPet = v; save(); })) });
  if (b.prose) rows.push({ name: T("停顿多久再问（毫秒）", "Pause before asking (ms)"), build: st => void st.addText(t => t.setValue(String(s.aiDelay))
    .onChange(v => { const n = parseInt(v); if (n >= 500) { s.aiDelay = n; save(); } })) });
  // Today's numbers
  rows.push({ name: T("今天的 AI 用量", "AI use today"), heading: true, cls: "tl-usage", desc: usageLines(p.ai.usage.today(), p.ai.usage.days(), capOf(s)).join("\n") });
  return rows;
}

/**
 * How many AI requests work at the same time (the rest wait in line). A web service takes more than programs on this
 * computer, where each request at work is a process of its own; one place always stays free for a quick ";;".
 */
function parallelRow(tab: RowsHost): Row {
  const p = tab.ctx, s = p.settings, web = s.aiBackend === "openai", max = web ? PARALLEL_API_MAX : PARALLEL_CLI_MAX, t = s.askTrigger, deep = t + t.slice(-1);
  const lim = limitsFor(parallelFor(s));
  const keep = lim.total > 1 ? T(`${deep} 最多占其中 ${lim.deep} 个，留一个位置给 ${t}。`, `${deep} takes at most ${lim.deep} of them, so a place stays free for ${t}.`)
    : T("只开 1 个时，所有请求排成一队，一个一个来。", "With 1, every request waits in one line, one after the other.");
  return { name: T("同时进行的 AI 请求", "AI requests at the same time"),
    desc: T(`几个 ${t} / ${deep} 可以同时在后台写，多出来的排队。${web ? "" : "每个同时进行的请求都要开一个 AI 程序，开多了更占内存。"}`,
      `How many ${t} / ${deep} requests work in the background at once; the rest wait in line. ${web ? "" : "Each one at work is an AI program of its own, so more use more memory. "}`) + keep,
    build: st => addPicker(st, Array.from({ length: max }, (_, i) => ({ value: String(i + 1), label: String(i + 1) + (i + 1 === (web ? 3 : 2) ? T("（默认）", " (default)") : "") })), String(parallelFor(s)), v => {
      if (web) s.aiParallelApi = Number(v); else s.aiParallelCli = Number(v);
      void p.saveNow(); p.tasks.board.recheck(); tab.refresh();
    }) };
}

/** Claude Code / Codex: check (install / sign in / update), model, program path. */
function cliRows(tab: RowsHost, provider: AiProvider): Row[] {
  const p = tab.ctx, s = p.settings, rows: Row[] = [];
  const save = () => { void p.saveNow(); };
  let drawModel = () => {};
  rows.push({ name: T("检测", "Check"), desc: T("点「检测」看看有没有装好、有没有登录", "Click Check to see if it is installed and signed in"), build: status => {
    const actions = (exe: string | null, signedIn: boolean | null) => {
      if (!exe) status.addButton(b => b.setButtonText(T("安装", "Install")).setCta().onClick(() => openTerminal(provider.command("install", null), LANG === "zh")));
      else if (signedIn === false) status.addButton(b => b.setButtonText(T("登录", "Sign in")).setCta().onClick(() => openTerminal(provider.command("login", exe), LANG === "zh")));
      if (exe) status.addButton(b => b.setButtonText(T("更新", "Update")).onClick(() => openTerminal(provider.command("update", exe), LANG === "zh")));
    };
    status.addButton(b => b.setButtonText(T("检测", "Check")).onClick(async () => {
      b.setDisabled(true); status.setDesc(T("检测中…", "Checking…"));
      try {
        const st = await provider.inspect(s.aiCommand);
        if (!st.path) status.setDesc(T(`没找到 ${provider.name}。点「安装」会打开一个窗口运行官方安装命令：`, `${provider.name} not found. Install opens a window running the official command: `) + provider.installCommand);
        else status.setDesc(`✓ ${st.path} (${st.version ?? "?"})` + (st.signedIn === false ? T("，但还没登录，点「登录」", " — not signed in, click Sign in") : st.signedIn ? T("，已登录", " — signed in") : ""));
        actions(st.path, st.signedIn);
        s.aiReady = !!st.path && st.signedIn !== false; void save();
        if (st.path) { await p.refreshModels(provider, st.path, st.version); drawModel(); }
        const found = status.descEl.getText();
        // Found and signed in: one real short answer shows how long it takes, which model it really uses, and whether
        // it works at all (a too-old Codex looks fine to the version check but cannot use its model)
        if (st.path && st.signedIn !== false) {
          status.setDesc(found + T("。正在让它回答一句…（会用一点点额度）", ". Asking it for one short answer… (uses a tiny bit of quota)"));
          status.setDesc(found + await answerCheck(p, provider));
          drawModel();
        }
        void p.checkAiNow(); // the small ⚠ next to the status light follows
      } catch (e) { status.setDesc("✗ " + (e as Error).message); }
      b.setDisabled(false);
    }));
  } });
  rows.push(modelRow(p, provider, () => p.modelList(provider), draw => {
    drawModel = draw;
    // Noticed a new version of the program since last time? Refresh the list quietly (no AI request).
    void provider.version(s.aiCommand).then(async v => {
      if (v.path && v.version !== (s.aiModels[provider.id]?.version ?? null)) { await p.refreshModels(provider, v.path, v.version); draw(); }
    }).catch(() => { /* not installed */ });
  }));
  rows.push(modelRow(p, provider, () => p.modelList(provider), () => { /* drawn again with the page */ }, true));
  rows.push({ name: T("程序路径", "Program path"), desc: T(`一般留空，会自动找到 ${provider.name}（「检测」会显示找到的是哪一个）`, `Usually empty: ${provider.name} is found automatically (Check shows which one)`),
    build: st => void st.addText(t => t.setPlaceholder(T("自动", "auto")).setValue(s.aiCommand).onChange(v => { s.aiCommand = v.trim(); save(); p.ai.stop(); })) });
  return rows;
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
    if (m === "MODEL_UNAVAILABLE") return T("。但它用不了自己的模型，多半是版本太旧：点右边的「更新」，或在下面换一个模型", ". But it cannot use its model, most likely it is out of date: click Update, or pick another model below");
    return T("。但回答时出错了：", ". But answering failed: ") + aiHintText(m).replace(/^⚠\s*/, "");
  }
}
