import { App, PluginSettingTab, Setting, requireApiVersion } from "obsidian";
import type { Plugin } from "obsidian";
import type { SettingDefinitionGroup, SettingDefinitionItem, SettingGroupItem } from "obsidian";
import type { PluginContext } from "../plugin-context";
import { openTerminal } from "../ai/cli/setup";
import { getProvider, listProviders } from "../ai/providers";
import { addPicker } from "./picker";
import { KEY_ACTIONS, KEY_PRESETS, KNOWN_USES, KeyAction, defaultKeys, effectiveKeys, keyFromEvent } from "./keys";
import { platform } from "../platform";
import { levelsFor } from "../features/practice/levels";
import { AiSetupModal } from "../ui/ai-setup";
import { AiBudget, BUDGETS, BUDGET_ORDER, chooseAi } from "./settings";
import { usageLines } from "./usage-text";
import { HabitsModal } from "../ui/habits-modal";
import { KEYS, LANG, withKeys } from "../i18n";
import { emptyHabits } from "../learning/habits";
import { Lang, T } from "../i18n";

/**
 * One row of the settings page. The same list of rows is drawn two ways: by display() on Obsidian before 1.13, and
 * through getSettingDefinitions() on 1.13+ (so every row can be found in Obsidian's settings search).
 */
interface Row { name: string; desc?: string; heading?: boolean; cls?: string; build?: (s: Setting) => void }


export class CoachSettingTab extends PluginSettingTab {
  constructor(app: App, readonly plugin: Plugin & PluginContext) { super(app, plugin); }
  /** The plugin as TeX Lantern sees it. Its own settings, not Obsidian's newer Plugin.settings (1.13+). */
  private get ctx(): PluginContext { return this.plugin; }

  /** Draw the page again after a change that alters other rows. */
  refresh() {
    if (requireApiVersion("1.13.0")) this.update();
    else this.display();
  }

  /** Fill one Setting from a row (both ways of drawing use this). */
  private fill(st: Setting, r: Row) {
    st.setName(r.name);
    if (r.desc) st.setDesc(r.desc);
    if (r.heading) st.setHeading();
    if (r.cls) st.settingEl.addClass(r.cls);
    r.build?.(st);
  }

  /** Obsidian 1.13+: the rows as groups (one per heading) so the settings search finds each of them. */
  getSettingDefinitions(): SettingDefinitionItem[] {
    const out: SettingDefinitionItem[] = [];
    let items: SettingGroupItem[] = [];
    let group: SettingDefinitionGroup = { type: "group", items };
    for (const r of this.rows()) {
      if (r.heading) {
        if (items.length || group.heading) out.push(group);
        items = [];
        group = { type: "group", heading: r.name, items };
        if (!r.desc) continue;
        // A note under the heading: its own row without a name
        items.push({ name: "", desc: r.desc, searchable: false, render: st => { st.setDesc(r.desc ?? ""); if (r.cls) st.settingEl.addClass(r.cls); } });
        continue;
      }
      items.push({ name: r.name, desc: r.desc, render: st => this.fill(st, r) });
    }
    if (items.length || group.heading) out.push(group);
    return out;
  }

  /** Obsidian before 1.13 calls this. */
  display() {
    const { containerEl } = this;
    containerEl.empty();
    for (const r of this.rows()) {
      if (r.heading && r.desc) {
        this.fill(new Setting(containerEl), { name: r.name, heading: true });
        containerEl.createDiv({ cls: "setting-item-description" + (r.cls ? " " + r.cls : ""), text: r.desc });
        continue;
      }
      this.fill(new Setting(containerEl), r);
    }
  }

  /** Keys used while gray text is showing: presets, "press a key", conflicts, reset. */
  keysRows(): Row[] {
    const p = this.plugin, s = this.ctx.settings;
    const rows: Row[] = [{ name: T("按键", "Keys"), heading: true, desc: T(
      platform.ai ? "这些键只在出现灰字（或模板空格子）时才归 TeX Lantern 用，平时还是原来的作用。“问 AI”例外：在笔记里随时都能按。" : "这些键只在出现灰字（或模板空格子）时才归 TeX Lantern 用，平时还是原来的作用。",
      platform.ai ? "These keys belong to TeX Lantern only while gray text (or template boxes) is showing; otherwise they do what they always do. “Ask AI” is the exception: it works any time in a note." : "These keys belong to TeX Lantern only while gray text (or template boxes) is showing; otherwise they do what they always do.") }];
    const names: Record<KeyAction, [string, string]> = {
      accept: ["用这个提示（也用来跳到下一个空格子）", "Accept (also jumps to the next box)"],
      word: ["只收下一个词", "Accept one word"],
      next: ["换下一个提示", "Next suggestion"],
      prev: ["换上一个提示", "Previous suggestion"],
      dismiss: ["不要这个提示", "Dismiss"],
      ai: ["问 AI（随时都能按，不只在有灰字时）", "Ask AI (works any time, not only with gray text)"],
    };
    const keys = effectiveKeys(s.keys), defaults = defaultKeys();
    const save = async () => { await p.saveData(s); p.applyKeys(); this.refresh(); };
    for (const a of KEY_ACTIONS.filter(x => x !== "ai" || platform.ai)) {
      const used = KNOWN_USES[keys[a]];
      const clash = KEY_ACTIONS.find(b => b !== a && keys[b] === keys[a]);
      const notes: string[] = [];
      if (keys[a] !== defaults[a]) notes.push(T(`默认是 ${platform.formatKey(defaults[a])}`, `Default: ${platform.formatKey(defaults[a])}`));
      if (clash) notes.push(T(`⚠ 和“${names[clash][0]}”用了同一个键`, `⚠ Same key as “${names[clash][1]}”`));
      else if (used && keys[a] !== defaults[a]) notes.push(T(`提醒：${used.zh}（有灰字时会先给 TeX Lantern）`, `Note: ${used.en} (TeX Lantern takes it first while gray text shows)`));
      rows.push({ name: T(names[a][0], names[a][1]), desc: notes.join("　"), build: row => {
        const opts = [...new Set([keys[a], ...KEY_PRESETS[a]])].map(k => ({ value: k, label: platform.formatKey(k) + (k === defaults[a] ? T("（默认）", " (default)") : "") }));
        addPicker(row, opts, keys[a], v => { s.keys[a] = v === defaults[a] ? undefined : v; void save(); });
        row.addButton(b => b.setButtonText(T("按下新键…", "Press a key…")).onClick(() => {
          b.setButtonText(T("请按键…（Esc 取消）", "Press a key… (Esc cancels)"));
          const onKey = (e: KeyboardEvent) => {
            const k = keyFromEvent(e);
            if (!k) return;
            e.preventDefault(); e.stopPropagation();
            window.removeEventListener("keydown", onKey, true);
            if (k === "Escape" && a !== "dismiss") { this.refresh(); return; }
            s.keys[a] = k === defaults[a] ? undefined : k;
            void save();
          };
          window.addEventListener("keydown", onKey, true);
        }));
      } });
    }
    rows.push({ name: T("恢复默认按键", "Restore default keys"), desc: T("上面所有键都回到默认。", "Puts every key above back to its default."),
      build: st => void st.addButton(b => b.setButtonText(T("恢复默认", "Restore defaults")).onClick(() => { s.keys = {}; void save(); })) });
    return rows;
  }

  aiRows(): Row[] {
    const p = this.plugin;
    const s = this.ctx.settings;
    const save = () => { void p.saveData(s); };
    if (!platform.ai) return [{ name: T("AI 补全", "AI completion"), heading: true, desc: T("AI 要用电脑上的 Claude Code 或 Codex，手机和平板上没有。其他提示都能照常用。", "AI uses Claude Code or Codex on a computer, so it is not available on phones and tablets. Everything else works as usual.") }];
    const rows: Row[] = [{ name: T("AI 补全", "AI completion"), heading: true, desc: T(`按 ${KEYS.ai}（可在上面的“按键”里改），AI 会续写一句，或者把光标前的白话（如“x 的平方除以 2”）变成公式。用你电脑上已登录的 Claude Code 或 Codex，走你的订阅，不需要 API key。`, `Press ${KEYS.ai} (change it under Keys above): AI continues your sentence, or turns plain words before the cursor (like “x squared over 2”) into a formula. Uses the Claude Code or Codex signed in on this computer — your subscription, no API key.`) }];
    rows.push({ name: T("用哪个", "Use"), build: use => {
      addPicker(use, [...listProviders().map(pr => ({ value: pr.id, label: pr.name })), { value: "off", label: T("关闭 AI", "AI off") }],
        s.aiBackend, v => { p.ai.stop(); chooseAi(s, v, getProvider(v)?.defaultModel ?? "", v === s.aiBackend ? s.aiReady : null); void save(); this.refresh(); });
      use.addButton(b => b.setButtonText(T("AI 引导", "AI setup")).onClick(() => new AiSetupModal(p, () => this.refresh()).open()));
    } });
    const provider = getProvider(s.aiBackend);
    if (!provider) return rows;
    // Finding a signed-in AI never turns it on: only this switch (or picking one above / "Use this") does
    rows.push({ name: T("允许 TeX Lantern 用 AI", "Let TeX Lantern use AI"),
      desc: T("打开后 AI 才会工作：会把光标附近的一小段文字发给上面选的 AI，用你的订阅额度（AI 能做哪些事看下面的模式）。代码块、行内代码和属性区里的内容不会被自动发送。关着时不会发送任何内容。",
        "AI works only when this is on: a short piece of text near the cursor goes to the AI chosen above, using your subscription (what AI may do is set by the mode below). Code blocks, inline code and properties are never sent by themselves. When off, nothing is sent."),
      build: st => void st.addToggle(t => t.setValue(s.aiConsent).onChange(v => { s.aiConsent = v; save(); })) });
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
          void p.checkAiNow(); // the small ⚠ next to the status light follows
        } catch (e) { status.setDesc("✗ " + (e as Error).message); }
        b.setDisabled(false);
      }));
    } });
    rows.push({ name: T("模型", "Model"), desc: LANG === "en" ? provider.modelHint.en : provider.modelHint.zh, build: model => {
      let custom = false;
      drawModel = () => {
        model.controlEl.empty();
        const list = p.modelList(provider);
        const known = list.some(m => m.id === s.aiModel);
        const opts = [...list.map(m => ({ value: m.id, label: LANG === "en" ? m.label.en : m.label.zh })), { value: "\u0000custom", label: T("自己填…", "Other…") }];
        addPicker(model, opts, known && !custom ? s.aiModel : "\u0000custom", v => {
          custom = v === "\u0000custom";
          if (!custom) { s.aiModel = v; void save(); p.ai.stop(); }
          drawModel();
        }, T("自己填：", "Other: ") + (s.aiModel || "—"));
        if (custom || !known) model.addText(t => t.setPlaceholder(T("模型名", "model name")).setValue(s.aiModel)
          .onChange(v => { s.aiModel = v.trim(); void save(); p.ai.stop(); }));
      };
      drawModel();
      // Noticed a new version of the program since last time? Refresh the list quietly (no AI request).
      void provider.version(s.aiCommand).then(async v => {
        if (v.path && v.version !== (s.aiModels[provider.id]?.version ?? null)) { await p.refreshModels(provider, v.path, v.version); drawModel(); }
      }).catch(() => { /* not installed */ });
    } });
    rows.push({ name: T("程序路径", "Program path"), desc: T("一般留空，会自动找（包括 %USERPROFILE%\\.local\\bin\\claude.exe）", "Usually empty: found automatically (incl. %USERPROFILE%\\.local\\bin\\claude.exe)"),
      build: st => void st.addText(t => t.setPlaceholder(T("自动", "auto")).setValue(s.aiCommand).onChange(v => { s.aiCommand = v.trim(); save(); p.ai.stop(); })) });
    rows.push({ name: T("测试速度", "Speed test"), desc: T("发一个真实的补全请求，看要等几秒", "Send a real request and see how long it takes"), build: test => {
      test.addButton(b => b.setButtonText(T("测试", "Test")).onClick(async () => {
        b.setDisabled(true); test.setDesc(T("请求中…（第一次要启动程序，会慢一点）", "Requesting… (the first one starts the program, a bit slower)"));
        const t0 = Date.now();
        try {
          const a = await p.ai.ask('Reply with ONLY: {"replace": 0, "insert": "\\frac{1}{2}", "hint": "分数"}', { kind: "test" });
          const t1 = (Date.now() - t0) / 1000;
          const t2s = Date.now();
          await p.ai.ask('Reply with ONLY: {"replace": 0, "insert": "x^2", "hint": "平方"}', { kind: "test" });
          test.setDesc(T(`✓ 第一次 ${t1.toFixed(1)} 秒，之后 ${((Date.now() - t2s) / 1000).toFixed(1)} 秒。回复：`, `✓ first ${t1.toFixed(1)} s, then ${((Date.now() - t2s) / 1000).toFixed(1)} s. Reply: `) + a.slice(0, 80));
        } catch (e) {
          const m = (e as Error).message;
          test.setDesc(m === "NOT_SIGNED_IN" ? T("✗ 还没登录，先点上面的「检测」再「登录」", "✗ Not signed in: click Check above, then Sign in") : "✗ " + m.slice(0, 200));
        }
        b.setDisabled(false);
      }));
    } });
    rows.push({ name: T("让 AI 写的开头", "Start of a request to AI"), desc: T(`打 ${s.askTrigger} 再写想要的东西（比如 ${s.askTrigger}三阶矩阵、${s.askTrigger}对上式求导），按 Tab。本地会的直接给，不会的才问 AI`, `Type ${s.askTrigger} then what you want (like ${s.askTrigger}3x3 matrix or ${s.askTrigger}derivative of the formula above) and press Tab. What TeX Lantern knows comes right away; only the rest goes to AI`),
      build: st => void st.addText(t => t.setValue(s.askTrigger).onChange(v => { if (v.trim()) { s.askTrigger = v.trim(); save(); } })) });
    rows.push({ name: T("你教的规则", "Rules you taught"), desc: s.aiRules.length ? s.aiRules.map(r => "· " + r).join("\n") : T(`还没有。打 ${s.askTrigger}以后电角度用 θ 再按 Tab，就能教它一条`, `None yet. Type ${s.askTrigger}from now on write vectors in bold and press Tab to teach one`), cls: "tl-usage",
      build: st => { if (s.aiRules.length) st.addButton(b => b.setButtonText(T("全部忘掉", "Forget all")).onClick(() => { s.aiRules = []; save(); this.refresh(); })); } });
    return [...rows, ...this.budgetRows()];
  }

  /** How much AI may do (four modes) and today's numbers. */
  budgetRows(): Row[] {
    const p = this.plugin, s = this.ctx.settings;
    const save = () => { void p.saveData(s); };
    const names: Record<AiBudget, string> = {
      local: T("纯本地：不用 AI", "Local only: no AI"),
      save: T("省额度（推荐）：只在你按 AI 快捷键时问", "Save quota (recommended): only when you press the AI key"),
      balanced: T("均衡：再加上打 $ 猜公式、长算式改写", "Balanced: also guess formulas at $ and rewrite long math"),
      smart: T("智能优先：再加上停顿时自动续写", "AI first: also continue your text when you pause"),
    };
    const b = BUDGETS[s.aiBudget];
    const rows: Row[] = [{ name: T("AI 用多少", "How much AI"), heading: true }];
    rows.push({ name: T("模式", "Mode"),
      desc: T(`模式只决定 AI 能做哪些事，不打开上面的“允许 TeX Lantern 用 AI”，哪一档都不会发送内容。${b.cap ? `这一档每天自己发的请求最多 ${b.cap} 次，到了就只用本地补全。` : ""}本地规则和你的习惯在哪一档都照常工作。`,
        `The mode only decides what AI may do; nothing is sent in any mode unless “Let TeX Lantern use AI” above is on.${b.cap ? ` This mode sends at most ${b.cap} requests a day by itself, then only local suggestions are used.` : ""} Local rules and your habits work in every mode.`),
      build: st => addPicker(st, BUDGET_ORDER.map(v => ({ value: v, label: names[v] })), s.aiBudget, v => { s.aiBudget = v as AiBudget; save(); this.refresh(); }) });
    if (b.prose) rows.push({ name: T("停顿多久再问（毫秒）", "Pause before asking (ms)"), build: st => void st.addText(t => t.setValue(String(s.aiDelay))
      .onChange(v => { const n = parseInt(v); if (n >= 500) { s.aiDelay = n; save(); } })) });
    // Today's numbers
    rows.push({ name: T("今天的 AI 用量", "AI use today"), heading: true, cls: "tl-usage", desc: usageLines(p.ai.usage.today(), p.ai.usage.days(), b.cap).join("\n") });
    return rows;
  }

  /** Every row of the page, in order. */
  rows(): Row[] {
    const p = this.plugin, s = this.ctx.settings;
    const save = () => p.saveData(s);
    const saveNow = () => { void save(); };
    const lv = s.practice, nLevels = levelsFor(platform.ai).length;
    const total = Object.keys(s.learned).length;
    return [
      { name: T("语言", "Language"), desc: T("提示用中文还是英文", "Language of the hints"), build: st => addPicker(st,
        [{ value: "auto", label: T("跟随 Obsidian", "Same as Obsidian") }, { value: "zh", label: "中文" }, { value: "en", label: "English" }],
        s.language, v => { s.language = v as "auto" | Lang; saveNow(); p.applyLanguage(); this.refresh(); }) },
      { name: T("闯关练习", "Practice levels"),
        desc: T(`新手引导：${nLevels} 关，先是基础关，再是进阶关，每关学一件事。现在：${lv.level > nLevels ? "已通关" : lv.level <= 0 ? "还没开始" : `第 ${lv.level} 关`}`, `Getting started: ${nLevels} short levels, basics first, then advanced, one thing each. Now: ${lv.level > nLevels ? "all done" : lv.level <= 0 ? "not started" : `level ${lv.level}`}`),
        build: st => void st
          .addButton(b => b.setButtonText(T("开始 / 继续", "Start / continue")).setCta().onClick(() => void p.openPractice()))
          .addButton(b => b.setButtonText(T("从头再来", "Start over")).onClick(async () => {
            await p.restartPractice(); this.refresh();
          })) },
      { name: T("练习笔记放在哪", "Practice note folder"),
        desc: T("练习笔记所在的文件夹。留空就放在 Obsidian 新建笔记的默认位置。改了以后点「挪过去」，原来那篇会被挪过去，不会多出一篇。", "Folder for the practice note. Leave empty to use Obsidian's default location for new notes. After changing it, click Move: the existing note is moved there, not copied."),
        build: st => void st
          .addText(t => t.setPlaceholder("TeX Lantern").setValue(s.practiceFolder).onChange(v => { s.practiceFolder = v; saveNow(); }))
          .addButton(b => b.setButtonText(T("挪过去", "Move")).onClick(() => void p.openPractice(true))) },
      { name: T("开启输入提示", "Suggestions on"), desc: T(withKeys("打字时在光标后显示灰色预测，Tab 接受，Esc 忽略"), withKeys("Gray suggestions after the cursor while you type; Tab to accept, Esc to dismiss")),
        build: st => void st.addToggle(t => t.setValue(s.enabled).onChange(v => { s.enabled = v; saveNow(); p.paintLight(); })) },
      { name: T("显示说明文字", "Show explanations"), desc: T("在灰色预测下面显示这条语法是什么意思", "Explain each suggestion below it"),
        build: st => void st.addToggle(t => t.setValue(s.showHints).onChange(v => { s.showHints = v; saveNow(); })) },
      { name: T("学会后隐藏说明", "Hide explanations once learned"), desc: T("同一条语法按 Tab 接受这么多次后，就不再显示说明（0 = 一直显示）", "After accepting the same thing this many times, stop explaining it (0 = always explain)"),
        build: st => void st.addText(t => t.setValue(String(s.fadeAfter)).onChange(v => { const n = parseInt(v); if (!isNaN(n) && n >= 0) { s.fadeAfter = n; saveNow(); } })) },
      { name: T("显示预览", "Show preview"), desc: T("在说明框里直接显示接受后的样子（公式渲染、列表、表格等）", "Show what it will look like (rendered formulas, lists, tables…)"),
        build: st => void st.addToggle(t => t.setValue(s.showPreview).onChange(v => { s.showPreview = v; saveNow(); })) },
      { name: T("从我的笔记里学", "Learn from my notes"), desc: T(`记住你笔记里写过的公式和英文长单词，打开头就用灰字补全整段（只在本地，不上传）。已记住 ${p.learner.size} 个公式`, `Remember formulas and long words from your notes and complete them from the first letters (local only). ${p.learner.size} formulas learned`),
        build: st => void st.addToggle(t => t.setValue(s.learnFromVault).onChange(v => { s.learnFromVault = v; saveNow(); void p.rebuildIndex(); })) },
      { name: T("选中文字时给建议", "Suggestions for selected text"), desc: T(withKeys("选中几行或几个字，停一下，灰字会建议变成列表、表格、粗体、公式……按 Tab 用它，Esc 不要"), withKeys("Select some lines or words and pause: gray text offers a list, table, bold, formula… Tab applies it, Esc says no")),
        build: st => void st.addToggle(t => t.setValue(s.selectionTips).onChange(v => { s.selectionTips = v; saveNow(); })) },
      { name: T("写完的行有问题时画线", "Underline problems in lines you just wrote"), desc: T("离开刚写的一行时，如果它有能确定修法的小问题（比如 ##标题 少了空格），下面画一条线；光标放回去就给修法", "When you leave a line you just wrote and it has a small problem with a sure fix (like ##Title without a space), it gets underlined; put the cursor back for the fix"),
        build: st => void st.addToggle(t => t.setValue(s.underlineProblems).onChange(v => { s.underlineProblems = v; saveNow(); })) },
      { name: T("写公式时", "While writing formulas"), heading: true },
      { name: T(withKeys("Tab 跳出括号"), withKeys("Tab jumps out of brackets")),
        desc: T(withKeys("光标后面是 } ) ] 或 $ 时，按 Tab 跳过去；分数的上面写完按 Tab 直接进下面那格"), withKeys("When } ) ] or $ comes right after the cursor, Tab jumps past it; from the top of a fraction straight into the bottom")),
        build: st => void st.addToggle(t => t.setValue(s.mathTabOut).onChange(v => { s.mathTabOut = v; saveNow(); })) },
      { name: T("退格删掉空的一对", "Backspace removes an empty pair"), desc: T("$|$、{|}、**|** 中间没东西时，按一次退格两边一起删", "With nothing between $|$, {|} or **|**, one Backspace removes both"),
        build: st => void st.addToggle(t => t.setValue(s.pairDelete).onChange(v => { s.pairDelete = v; saveNow(); })) },
      { name: T("边写边看公式", "Live formula preview"), desc: T("光标在公式里时，下面一直显示它现在的样子", "While the cursor is in a formula, show how it looks right below"),
        build: st => void st.addToggle(t => t.setValue(s.mathPreview).onChange(v => { s.mathPreview = v; saveNow(); })) },
      { name: T("括号配色", "Bracket colors"), desc: T("公式里一层层的括号用不同颜色，光标所在的那一对会高亮，一眼看出有没有少写", "Nested brackets get different colors and the pair around the cursor lights up, so a missing one is easy to spot"),
        build: st => void st.addToggle(t => t.setValue(s.bracketColors).onChange(v => { s.bracketColors = v; saveNow(); })) },
      ...this.keysRows(),
      ...this.aiRows(),
      { name: T("习惯", "Habits"), heading: true },
      { name: T("按 Esc 几次就不再提示", "Stop a hint after this many Esc"), desc: T(`同一条提示被你按 Esc 这么多次（而且从没用过），就不再出现（0 = 永不屏蔽）。现在屏蔽了 ${s.habits.muted.length} 条`, `If you dismiss the same hint this many times (and never used it), it stops appearing (0 = never). ${s.habits.muted.length} hidden now`),
        build: st => void st
          .addText(t => t.setValue(String(s.muteAfter)).onChange(v => { const n = parseInt(v); if (n >= 0) { s.muteAfter = n; saveNow(); } }))
          .addButton(b => b.setButtonText(T("全部恢复", "Restore all")).onClick(() => { s.habits.muted = []; s.habits.skips = {}; saveNow(); this.refresh(); })) },
      { name: T("我的习惯", "My habits"), desc: T("看看记住了你哪些习惯（常选的、改过的写法、公式写法…），可以单独删、导出到别的设备、或全部清空", "See what has been learned about how you type (usual picks, your own versions, notation…); forget items, move them to another device, or clear all"),
        build: st => void st.addButton(b => b.setButtonText(T("打开", "Open")).onClick(() => new HabitsModal(p).open())) },
      { name: T("学习进度", "Progress"), desc: T(`已经用过 ${total} 种语法`, `${total} kinds of syntax used`),
        build: st => void st.addButton(b => b.setButtonText(T("重置", "Reset")).onClick(() => { s.learned = {}; p.replaceHabits(emptyHabits()); saveNow(); this.refresh(); })) },
    ];
  }
}
