import { App, PluginSettingTab, Setting } from "obsidian";
import type TexLantern from "../main";
import { openTerminal } from "../ai/cli/setup";
import { getProvider, listProviders } from "../ai/providers";
import { addPicker } from "./picker";
import { KEY_ACTIONS, KEY_PRESETS, KNOWN_USES, KeyAction, defaultKeys, effectiveKeys, keyFromEvent } from "./keys";
import { platform } from "../platform";
import { levelsFor } from "../features/practice/levels";
import { AiSetupModal } from "../ui/ai-setup";
import { chooseAi } from "./settings";
import { HabitsModal } from "../ui/habits-modal";
import { KEYS, LANG, withKeys } from "../i18n";
import { emptyHabits } from "../learning/habits";
import { Lang, T } from "../i18n";

export class CoachSettingTab extends PluginSettingTab {
  constructor(app: App, readonly plugin: TexLantern) { super(app, plugin); }

  /** Keys used while gray text is showing: presets, "press a key", conflicts, reset. */
  keysSection(el: HTMLElement) {
    const p = this.plugin, s = p.settings;
    new Setting(el).setName(T("按键", "Keys")).setHeading();
    el.createDiv({ cls: "setting-item-description", text: T(
      platform.ai ? "这些键只在出现灰字（或模板空格子）时才归 TeX Lantern 用，平时还是原来的作用。“问 AI”例外：在笔记里随时都能按。" : "这些键只在出现灰字（或模板空格子）时才归 TeX Lantern 用，平时还是原来的作用。",
      platform.ai ? "These keys belong to TeX Lantern only while gray text (or template boxes) is showing; otherwise they do what they always do. “Ask AI” is the exception: it works any time in a note." : "These keys belong to TeX Lantern only while gray text (or template boxes) is showing; otherwise they do what they always do.") });
    const names: Record<KeyAction, [string, string]> = {
      accept: ["用这个提示（也用来跳到下一个空格子）", "Accept (also jumps to the next box)"],
      word: ["只收下一个词", "Accept one word"],
      next: ["换下一个提示", "Next suggestion"],
      prev: ["换上一个提示", "Previous suggestion"],
      dismiss: ["不要这个提示", "Dismiss"],
      ai: ["问 AI（随时都能按，不只在有灰字时）", "Ask AI (works any time, not only with gray text)"],
    };
    const keys = effectiveKeys(s.keys), defaults = defaultKeys();
    const save = async () => { await p.saveData(s); p.applyKeys(); this.display(); };
    for (const a of KEY_ACTIONS.filter(x => x !== "ai" || platform.ai)) {
      const row = new Setting(el).setName(T(names[a][0], names[a][1]));
      const used = KNOWN_USES[keys[a]];
      const clash = KEY_ACTIONS.find(b => b !== a && keys[b] === keys[a]);
      const notes: string[] = [];
      if (keys[a] !== defaults[a]) notes.push(T(`默认是 ${platform.formatKey(defaults[a])}`, `Default: ${platform.formatKey(defaults[a])}`));
      if (clash) notes.push(T(`⚠ 和“${names[clash][0]}”用了同一个键`, `⚠ Same key as “${names[clash][1]}”`));
      else if (used && keys[a] !== defaults[a]) notes.push(T(`提醒：${used.zh}（有灰字时会先给 TeX Lantern）`, `Note: ${used.en} (TeX Lantern takes it first while gray text shows)`));
      row.setDesc(notes.join("　"));
      const opts = [...new Set([keys[a], ...KEY_PRESETS[a]])].map(k => ({ value: k, label: platform.formatKey(k) + (k === defaults[a] ? T("（默认）", " (default)") : "") }));
      addPicker(row, opts, keys[a], v => { s.keys[a] = v === defaults[a] ? undefined : v; void save(); });
      row.addButton(b => b.setButtonText(T("按下新键…", "Press a key…")).onClick(() => {
        b.setButtonText(T("请按键…（Esc 取消）", "Press a key… (Esc cancels)"));
        const onKey = (e: KeyboardEvent) => {
          const k = keyFromEvent(e);
          if (!k) return;
          e.preventDefault(); e.stopPropagation();
          window.removeEventListener("keydown", onKey, true);
          if (k === "Escape" && a !== "dismiss") { this.display(); return; }
          s.keys[a] = k === defaults[a] ? undefined : k;
          void save();
        };
        window.addEventListener("keydown", onKey, true);
      }));
    }
    new Setting(el).setName(T("恢复默认按键", "Restore default keys"))
      .setDesc(T("上面所有键都回到默认。", "Puts every key above back to its default."))
      .addButton(b => b.setButtonText(T("恢复默认", "Restore defaults")).onClick(() => { s.keys = {}; void save(); }));
  }

  aiSection(el: HTMLElement) {
    const p = this.plugin;
    const s = p.settings;
    const save = () => { void p.saveData(s); };
    new Setting(el).setName(T("AI 补全", "AI completion")).setHeading();
    if (!platform.ai) {
      el.createDiv({ cls: "setting-item-description", text: T("AI 要用电脑上的 Claude Code 或 Codex，手机和平板上没有。其他提示都能照常用。", "AI uses Claude Code or Codex on a computer, so it is not available on phones and tablets. Everything else works as usual.") });
      return;
    }
    el.createDiv({ cls: "setting-item-description", text: T(`按 ${KEYS.ai}（可在上面的“按键”里改），AI 会续写一句，或者把光标前的白话（如“x 的平方除以 2”）变成公式。用你电脑上已登录的 Claude Code 或 Codex，走你的订阅，不需要 API key。`, `Press ${KEYS.ai} (change it under Keys above): AI continues your sentence, or turns plain words before the cursor (like “x squared over 2”) into a formula. Uses the Claude Code or Codex signed in on this computer — your subscription, no API key.`) });
    const use = new Setting(el).setName(T("用哪个", "Use"));
    addPicker(use, [...listProviders().map(pr => ({ value: pr.id, label: pr.name })), { value: "off", label: T("关闭 AI", "AI off") }],
      s.aiBackend, v => { p.ai.stop(); chooseAi(s, v, getProvider(v)?.defaultModel ?? "", v === s.aiBackend ? s.aiReady : null); void save(); this.display(); });
    use.addButton(b => b.setButtonText(T("AI 引导", "AI setup")).onClick(() => new AiSetupModal(p, () => this.display()).open()));
    const provider = getProvider(s.aiBackend);
    if (!provider) return;
    // Finding a signed-in AI never turns it on: only this switch (or picking one above / "Use this") does
    new Setting(el).setName(T("允许 TeX Lantern 用 AI", "Let TeX Lantern use AI"))
      .setDesc(T("打开后，打 $ 猜公式、长算式改写这类功能会把光标附近的一小段文字发给上面选的 AI，用你的订阅额度。关着时只有你按 AI 快捷键才会问。",
        "When on, guessing formulas at $ and rewriting long math send a short piece of text near the cursor to the AI chosen above, using your subscription. When off, AI is asked only when you press the AI hotkey."))
      .addToggle(t => t.setValue(s.aiConsent).onChange(v => { s.aiConsent = v; save(); }));
    const status = new Setting(el).setName(T("检测", "Check")).setDesc(T("点「检测」看看有没有装好、有没有登录", "Click Check to see if it is installed and signed in"));
    const actions = (exe: string | null, signedIn: boolean | null) => {
      if (!exe) status.addButton(b => b.setButtonText(T("安装", "Install")).setCta().onClick(() => openTerminal(provider.command("install", null), LANG === "zh")));
      else if (signedIn === false) status.addButton(b => b.setButtonText(T("登录", "Sign in")).setCta().onClick(() => openTerminal(provider.command("login", exe), LANG === "zh")));
      if (exe) status.addButton(b => b.setButtonText(T("更新", "Update")).onClick(() => openTerminal(provider.command("update", exe), LANG === "zh")));
    };
    status.addButton(b => b.setButtonText(T("检测", "Check")).onClick(async () => {
      b.setDisabled(true); status.setDesc(T("检测中…（会发一个很小的测试请求）", "Checking… (sends one tiny test request)"));
      try {
        const st = await provider.inspect(s.aiCommand);
        if (!st.path) status.setDesc(T(`没找到 ${provider.name}。点「安装」会打开一个窗口运行官方安装命令：`, `${provider.name} not found. Install opens a window running the official command: `) + provider.installCommand);
        else status.setDesc(`✓ ${st.path} (${st.version ?? "?"})` + (st.signedIn === false ? T("，但还没登录，点「登录」", " — not signed in, click Sign in") : st.signedIn ? T("，已登录", " — signed in") : ""));
        actions(st.path, st.signedIn);
        s.aiReady = !!st.path && st.signedIn !== false; void save();
        if (st.path) { await p.refreshModels(provider, st.path, st.version); drawModel(); }
      } catch (e) { status.setDesc("✗ " + (e as Error).message); }
      b.setDisabled(false);
    }));
    const model = new Setting(el).setName(T("模型", "Model")).setDesc(LANG === "en" ? provider.modelHint.en : provider.modelHint.zh);
    let custom = false;
    const drawModel = () => {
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
    new Setting(el).setName(T("程序路径", "Program path")).setDesc(T("一般留空，会自动找（包括 %USERPROFILE%\\.local\\bin\\claude.exe）", "Usually empty: found automatically (incl. %USERPROFILE%\\.local\\bin\\claude.exe)"))
      .addText(t => t.setPlaceholder(T("自动", "auto")).setValue(s.aiCommand).onChange(v => { s.aiCommand = v.trim(); save(); p.ai.stop(); }));
    const test = new Setting(el).setName(T("测试速度", "Speed test")).setDesc(T("发一个真实的补全请求，看要等几秒", "Send a real request and see how long it takes"));
    test.addButton(b => b.setButtonText(T("测试", "Test")).onClick(async () => {
      b.setDisabled(true); test.setDesc(T("请求中…（第一次要启动程序，会慢一点）", "Requesting… (the first one starts the program, a bit slower)"));
      const t0 = Date.now();
      try {
        const a = await p.ai.ask('Reply with ONLY: {"replace": 0, "insert": "\\frac{1}{2}", "hint": "分数"}');
        const t1 = (Date.now() - t0) / 1000;
        const t2s = Date.now();
        await p.ai.ask('Reply with ONLY: {"replace": 0, "insert": "x^2", "hint": "平方"}');
        test.setDesc(T(`✓ 第一次 ${t1.toFixed(1)} 秒，之后 ${((Date.now() - t2s) / 1000).toFixed(1)} 秒。回复：`, `✓ first ${t1.toFixed(1)} s, then ${((Date.now() - t2s) / 1000).toFixed(1)} s. Reply: `) + a.slice(0, 80));
      } catch (e) {
        const m = (e as Error).message;
        test.setDesc(m === "NOT_SIGNED_IN" ? T("✗ 还没登录，先点上面的「检测」再「登录」", "✗ Not signed in: click Check above, then Sign in") : "✗ " + m.slice(0, 200));
      }
      b.setDisabled(false);
    }));
    new Setting(el).setName(T("打 $ 时让 AI 猜整条公式", "Let AI guess the whole formula when I type $"))
      .setDesc(T("打 $ 开始写公式时，AI 根据前面的文字猜你要写哪条公式，灰字给你，按 Tab 就用。只在打 $（或写到“可得：”这类话停一下）时问一次，同样的内容不会重复问，每次很短。AI 没装好时只用本地的猜测",
        "When you type $ to start a formula, AI guesses which formula you want from the text before it. It asks only at $ (or after “we get:” and a pause), never twice for the same text, and keeps each request short. Without AI, only local guesses are used"))
      .addToggle(t => t.setValue(s.aiFormula).onChange(v => { s.aiFormula = v; save(); }));
    const u = s.aiUsage, today = u.day === new Date().toISOString().slice(0, 10);
    new Setting(el).setName(T("今天的 AI 用量", "AI use today"))
      .setDesc(today && u.requests ? T(`今天问了 ${u.requests} 次，约 ${u.tokens.toLocaleString()} token（粗略估算）`, `${u.requests} requests today, about ${u.tokens.toLocaleString()} tokens (rough estimate)`) : T("今天还没用过", "Not used today"));
    new Setting(el).setName(T("停顿时自动问 AI", "Ask AI when I pause")).setDesc(T("打字停下来、规则又没有提示时，自动请 AI 预测。会持续消耗额度，默认关", "When you stop typing and no rule has a hint, ask AI automatically. Uses your quota continuously; off by default"))
      .addToggle(t => t.setValue(s.aiAuto).onChange(v => { s.aiAuto = v; save(); }));
    new Setting(el).setName(T("停顿多久（毫秒）", "Pause length (ms)")).addText(t => t.setValue(String(s.aiDelay))
      .onChange(v => { const n = parseInt(v); if (n >= 500) { s.aiDelay = n; save(); } }));
  }
  display() {
    const { containerEl } = this;
    const s = this.plugin.settings;
    const save = () => this.plugin.saveData(s);
    const saveNow = () => { void saveNow(); };
    containerEl.empty();
    addPicker(new Setting(containerEl).setName(T("语言", "Language")).setDesc(T("提示用中文还是英文", "Language of the hints")),
      [{ value: "auto", label: T("跟随 Obsidian", "Same as Obsidian") }, { value: "zh", label: "中文" }, { value: "en", label: "English" }],
      s.language, v => { s.language = v as "auto" | Lang; saveNow(); this.plugin.applyLanguage(); this.display(); });
    const lv = this.plugin.settings.practice, nLevels = levelsFor(platform.ai).length;
    new Setting(containerEl).setName(T("闯关练习", "Practice levels"))
      .setDesc(T(`新手引导：${nLevels} 关，先是基础关，再是进阶关，每关学一件事。现在：${lv.level > nLevels ? "已通关" : lv.level <= 0 ? "还没开始" : `第 ${lv.level} 关`}`, `Getting started: ${nLevels} short levels, basics first, then advanced, one thing each. Now: ${lv.level > nLevels ? "all done" : lv.level <= 0 ? "not started" : `level ${lv.level}`}`))
      .addButton(b => b.setButtonText(T("开始 / 继续", "Start / continue")).setCta().onClick(() => void this.plugin.openPractice()))
      .addButton(b => b.setButtonText(T("从头再来", "Start over")).onClick(async () => {
        this.plugin.settings.practice = { level: 0, done: [] }; await save(); await this.plugin.openPractice(); this.display();
      }));
    new Setting(containerEl).setName(T("练习笔记放在哪", "Practice note folder"))
      .setDesc(T("练习笔记所在的文件夹。留空就放在 Obsidian 新建笔记的默认位置。改了以后点「挪过去」，原来那篇会被挪过去，不会多出一篇。", "Folder for the practice note. Leave empty to use Obsidian's default location for new notes. After changing it, click Move: the existing note is moved there, not copied."))
      .addText(t => t.setPlaceholder("TeX Lantern").setValue(s.practiceFolder).onChange(v => { s.practiceFolder = v; saveNow(); }))
      .addButton(b => b.setButtonText(T("挪过去", "Move")).onClick(() => void this.plugin.openPractice(true)));
    new Setting(containerEl).setName(T("开启输入提示", "Suggestions on")).setDesc(T(withKeys("打字时在光标后显示灰色预测，Tab 接受，Esc 忽略"), withKeys("Gray suggestions after the cursor while you type; Tab to accept, Esc to dismiss")))
      .addToggle(t => t.setValue(s.enabled).onChange(v => { s.enabled = v; saveNow(); this.plugin.paintLight(); }));
    new Setting(containerEl).setName(T("显示说明文字", "Show explanations")).setDesc(T("在灰色预测下面显示这条语法是什么意思", "Explain each suggestion below it"))
      .addToggle(t => t.setValue(s.showHints).onChange(v => { s.showHints = v; saveNow(); }));
    new Setting(containerEl).setName(T("学会后隐藏说明", "Hide explanations once learned")).setDesc(T("同一条语法按 Tab 接受这么多次后，就不再显示说明（0 = 一直显示）", "After accepting the same thing this many times, stop explaining it (0 = always explain)"))
      .addText(t => t.setValue(String(s.fadeAfter)).onChange(v => { const n = parseInt(v); if (!isNaN(n) && n >= 0) { s.fadeAfter = n; saveNow(); } }));
    new Setting(containerEl).setName(T("显示预览", "Show preview")).setDesc(T("在说明框里直接显示接受后的样子（公式渲染、列表、表格等）", "Show what it will look like (rendered formulas, lists, tables…)"))
      .addToggle(t => t.setValue(s.showPreview).onChange(v => { s.showPreview = v; saveNow(); }));
    new Setting(containerEl).setName(T("从我的笔记里学", "Learn from my notes")).setDesc(T(`记住你笔记里写过的公式和英文长单词，打开头就用灰字补全整段（只在本地，不上传）。已记住 ${this.plugin.learner.size} 个公式`, `Remember formulas and long words from your notes and complete them from the first letters (local only). ${this.plugin.learner.size} formulas learned`))
      .addToggle(t => t.setValue(s.learnFromVault).onChange(v => { s.learnFromVault = v; saveNow(); void this.plugin.rebuildIndex(); }));
    new Setting(containerEl).setName(T("写公式时", "While writing formulas")).setHeading();
    new Setting(containerEl).setName(T(withKeys("Tab 跳出括号"), withKeys("Tab jumps out of brackets")))
      .setDesc(T(withKeys("光标后面是 } ) ] 或 $ 时，按 Tab 跳过去；分数的上面写完按 Tab 直接进下面那格"), withKeys("When } ) ] or $ comes right after the cursor, Tab jumps past it; from the top of a fraction straight into the bottom")))
      .addToggle(t => t.setValue(s.mathTabOut).onChange(v => { s.mathTabOut = v; saveNow(); }));
    new Setting(containerEl).setName(T("退格删掉空的一对", "Backspace removes an empty pair"))
      .setDesc(T("$|$、{|}、**|** 中间没东西时，按一次退格两边一起删", "With nothing between $|$, {|} or **|**, one Backspace removes both"))
      .addToggle(t => t.setValue(s.pairDelete).onChange(v => { s.pairDelete = v; saveNow(); }));
    new Setting(containerEl).setName(T("边写边看公式", "Live formula preview"))
      .setDesc(T("光标在公式里时，下面一直显示它现在的样子", "While the cursor is in a formula, show how it looks right below"))
      .addToggle(t => t.setValue(s.mathPreview).onChange(v => { s.mathPreview = v; saveNow(); }));
    new Setting(containerEl).setName(T("括号配色", "Bracket colors"))
      .setDesc(T("公式里一层层的括号用不同颜色，光标所在的那一对会高亮，一眼看出有没有少写", "Nested brackets get different colors and the pair around the cursor lights up, so a missing one is easy to spot"))
      .addToggle(t => t.setValue(s.bracketColors).onChange(v => { s.bracketColors = v; saveNow(); }));
    this.keysSection(containerEl);
    this.aiSection(containerEl);
    new Setting(containerEl).setName(T("按 Esc 几次就不再提示", "Stop a hint after this many Esc")).setDesc(T(`同一条提示被你按 Esc 这么多次（而且从没用过），就不再出现（0 = 永不屏蔽）。现在屏蔽了 ${s.habits.muted.length} 条`, `If you dismiss the same hint this many times (and never used it), it stops appearing (0 = never). ${s.habits.muted.length} hidden now`))
      .addText(t => t.setValue(String(s.muteAfter)).onChange(v => { const n = parseInt(v); if (n >= 0) { s.muteAfter = n; saveNow(); } }))
      .addButton(b => b.setButtonText(T("全部恢复", "Restore all")).onClick(() => { s.habits.muted = []; s.habits.skips = {}; saveNow(); this.display(); }));
    new Setting(containerEl).setName(T("我的习惯", "My habits"))
      .setDesc(T("看看记住了你哪些习惯（常选的、改过的写法、公式写法…），可以单独删、导出到别的设备、或全部清空", "See what has been learned about how you type (usual picks, your own versions, notation…); forget items, move them to another device, or clear all"))
      .addButton(b => b.setButtonText(T("打开", "Open")).onClick(() => new HabitsModal(this.plugin).open()));
    const total = Object.keys(s.learned).length;
    new Setting(containerEl).setName(T("学习进度", "Progress")).setDesc(T(`已经用过 ${total} 种语法`, `${total} kinds of syntax used`))
      .addButton(b => b.setButtonText(T("重置", "Reset")).onClick(() => { s.learned = {}; this.plugin.replaceHabits(emptyHabits()); saveNow(); this.display(); }));
  }
}
