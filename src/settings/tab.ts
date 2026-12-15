import { App, PluginSettingTab, Setting, requireApiVersion } from "obsidian";
import type { Plugin } from "obsidian";
import type { SettingDefinitionGroup, SettingDefinitionItem, SettingGroupItem } from "obsidian";
import type { PluginContext } from "../plugin-context";
import type { Row } from "./row";
import { aiRows } from "./ai-rows";
import { addPicker } from "./picker";
import { KEY_ACTIONS, KEY_PRESETS, KNOWN_USES, KeyAction, defaultKeys, effectiveKeys, keyFromEvent } from "./keys";
import { platform } from "../platform";
import { levelsFor } from "../features/practice/levels";
import { HabitsModal } from "../ui/habits-modal";
import { withKeys } from "../i18n";
import { emptyHabits } from "../learning/habits";
import { Lang, T } from "../i18n";



export class CoachSettingTab extends PluginSettingTab {
  constructor(app: App, readonly plugin: Plugin & PluginContext) { super(app, plugin); }
  /** The plugin as TeX Lantern sees it. Its own settings, not Obsidian's newer Plugin.settings (1.13+). */
  get ctx(): PluginContext { return this.plugin; }
  private stopCapture: (() => void) | null = null; // waiting for "Press a key…": stopped when the settings close
  hide() { this.stopCapture?.(); }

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
      platform.cli ? "这些键只在出现灰字（或模板空格子）时才归 TeX Lantern 用，平时还是原来的作用。“问 AI”例外：在笔记里随时都能按。" : "这些键只在出现灰字（或模板空格子）时才归 TeX Lantern 用，平时还是原来的作用。",
      platform.cli ? "These keys belong to TeX Lantern only while gray text (or template boxes) is showing; otherwise they do what they always do. “Ask AI” is the exception: it works any time in a note." : "These keys belong to TeX Lantern only while gray text (or template boxes) is showing; otherwise they do what they always do.") }];
    const names: Record<KeyAction, [string, string]> = {
      accept: ["用这个提示（也用来跳到下一个空格子）", "Accept (also jumps to the next box)"],
      word: ["只收下一个词", "Accept one word"],
      next: ["换下一个提示", "Next suggestion"],
      prev: ["换上一个提示", "Previous suggestion"],
      dismiss: ["不要这个提示", "Dismiss"],
      ai: ["问 AI（随时都能按，不只在有灰字时）", "Ask AI (works any time, not only with gray text)"],
    };
    const keys = effectiveKeys(s.keys), defaults = defaultKeys();
    const save = async () => { await p.saveNow(); p.applyKeys(); this.refresh(); };
    for (const a of KEY_ACTIONS.filter(x => x !== "ai" || platform.cli)) {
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
            this.stopCapture?.();
            if (k === "Escape" && a !== "dismiss") { this.refresh(); return; }
            s.keys[a] = k === defaults[a] ? undefined : k;
            void save();
          };
          this.stopCapture?.(); window.addEventListener("keydown", onKey, true);
          this.stopCapture = () => { window.removeEventListener("keydown", onKey, true); this.stopCapture = null; };
        }));
      } });
    }
    rows.push({ name: T("恢复默认按键", "Restore default keys"), desc: T("上面所有键都回到默认。", "Puts every key above back to its default."),
      build: st => void st.addButton(b => b.setButtonText(T("恢复默认", "Restore defaults")).onClick(() => { s.keys = {}; void save(); })) });
    return rows;
  }

  /** Every row of the page, in order. */
  rows(): Row[] {
    const p = this.plugin, s = this.ctx.settings;
    const save = () => p.saveNow();
    const saveNow = () => { void save(); };
    const lv = s.practice, nLevels = levelsFor(platform.cli).length;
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
      { name: T("从我的笔记里学", "Learn from my notes"), desc: T(`你打开或改过的笔记，会记住里面的公式、常用词和写法，打开头就用灰字补全（只在这台设备上，不上传）。已经从 ${p.learner.noteCount} 篇笔记记住 ${p.learner.size} 个公式`, `Notes you open or edit: their formulas, words and notation are remembered and completed from the first letters (this device only, never uploaded). ${p.learner.size} formulas from ${p.learner.noteCount} notes so far`),
        build: st => void st.addToggle(t => t.setValue(s.learnFromVault).onChange(v => { s.learnFromVault = v; saveNow(); void p.rebuildIndex().then(() => this.refresh()); })) },
      { name: T("从整个仓库学一次", "Learn from the whole vault once"), desc: T("平时只学你打开过和改过的笔记。想马上用上所有旧笔记，就点一次：会读一遍全部笔记（最多 3000 篇，没变过的跳过），只在你点的时候做", "Normally only notes you open or edit are learned. To use all your older notes right away, click once: every note is read (up to 3000, unchanged ones skipped), only when you click"),
        build: st => void st.addButton(b => b.setButtonText(T("开始", "Start")).setDisabled(!s.learnFromVault).onClick(() => {
          b.setDisabled(true).setButtonText(T("正在读…", "Reading…"));
          void p.learnAll().then(() => this.refresh());
        })) },
      { name: T("从我的选择里学", "Learn from my choices"), desc: T("记住你按 Tab 选了什么、选完又改成什么、在哪些说法后面写哪条公式，下次排在前面（只在这台设备上）。关掉后不再记新的，已经记住的照样用，在「我的习惯」里能看和删", "Remember what you pick with Tab, how you change it, and which formula you write after which words, so it comes first next time (this device only). Off: nothing new is kept; what is already kept is still used, and can be seen and removed in My habits"),
        build: st => void st.addToggle(t => t.setValue(s.learnHabits).onChange(v => { s.learnHabits = v; saveNow(); })) },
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
      ...aiRows(this),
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
