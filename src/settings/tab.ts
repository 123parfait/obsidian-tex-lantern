import { App, PluginSettingTab, Setting, requireApiVersion } from "obsidian";
import type { Plugin } from "obsidian";
import type { SettingDefinitionGroup, SettingDefinitionItem, SettingGroupItem } from "obsidian";
import type { PluginContext } from "../plugin-context";
import { localThisWeek } from "../ai/usage";
import type { Row } from "./row";
import { aiRows } from "./ai-rows";
import { aiMoreRows } from "./ai-more";
import { addPicker } from "./picker";
import { toolbarRow } from "./toolbar-row";
import { KEY_ACTIONS, KEY_PRESETS, KNOWN_USES, KeyAction, defaultKeys, effectiveKeys, keyFromEvent } from "./keys";
import { platform } from "../platform";
import { imageRowsChanged } from "../extras/image-rows";
import { levelsFor } from "../features/practice/levels";
import { HabitsModal } from "../ui/habits-modal";
import { withKeys } from "../i18n";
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
    else this.drawRows();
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
        items.push({ name: "", desc: r.desc, searchable: false, render: st => { st.setDesc(r.desc ?? ""); if (r.cls) st.settingEl.addClass(r.cls); r.build?.(st); } }); // (its button too: 高级 is opened with it)
        continue;
      }
      items.push({ name: r.name, desc: r.desc, render: st => this.fill(st, r) });
    }
    if (items.length || group.heading) out.push(group);
    return out;
  }

  /** Obsidian before 1.13 calls this (our own code calls drawRows: display is on its way out, and the community scan says so). */
  display() { this.drawRows(); }
  private drawRows() {
    const { containerEl } = this;
    containerEl.empty();
    for (const r of this.rows()) {
      if (r.heading && r.desc) {
        this.fill(new Setting(containerEl), { name: r.name, heading: true, build: r.build });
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
      platform.cli ? "这些键只在出现灰字（或模板空格子）时才归 TeX Lantern 用，平时还是原来的作用。“灯笼键”例外：在笔记里随时都能按。" : "这些键只在出现灰字（或模板空格子）时才归 TeX Lantern 用，平时还是原来的作用。",
      platform.cli ? "These keys belong to TeX Lantern only while gray text (or template boxes) is showing; otherwise they do what they always do. “Lantern key” is the exception: it works any time in a note." : "These keys belong to TeX Lantern only while gray text (or template boxes) is showing; otherwise they do what they always do.") }];
    const names: Record<KeyAction, [string, string]> = {
      accept: ["用这个提示（也用来跳到下一个空格子）", "Accept (also jumps to the next box)"],
      word: ["只收下一个词", "Accept one word"],
      next: ["换下一个提示", "Next suggestion"],
      prev: ["换上一个提示", "Previous suggestion"],
      dismiss: ["不要这个提示", "Dismiss"],
      ai: ["灯笼键：选中文字时打开工具栏，有没发的问题时回到它，在讨论旁进入讨论，空行上打开灯笼菜单，其他时候打开讨论搜索（随时都能按）", "Lantern key: the toolbar for selected text, back to a question not sent yet, into a discussion next to it, the lantern menu on an empty line, otherwise the discussion search (works any time)"],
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

  /** 高级 is open (only while this settings page is open; it starts folded every time). */
  advanced = false;

  /** What it wrote for you this week with no AI (user 12-19: the local part should be seen; 12-27: here, not on the light). */
  private localWeek(): string {
    const n = localThisWeek(this.plugin.ai?.usage.days() ?? []);
    return n ? T(`。这周本地帮你写了 ${n} 处，不花 AI`, `. Wrote ${n} thing${n === 1 ? "" : "s"} for you locally this week, no AI`) : "";
  }

  /** Every row of the page, in order: the first screen, then 高级 (folded unless opened). */
  rows(): Row[] {
    const p = this.plugin, s = this.ctx.settings;
    const save = () => p.saveNow();
    const saveNow = () => { void save(); };
    const lv = s.practice, nLevels = levelsFor(platform.cli).length;
    const shows = !s.showHints ? (s.showPreview ? "all" : "gray") : s.showPreview ? "all" : "hints";
    return [
      { name: T("语言", "Language"), desc: T("提示用中文还是英文", "Language of the hints"), build: st => addPicker(st,
        [{ value: "auto", label: T("跟随 Obsidian", "Same as Obsidian") }, { value: "zh", label: "中文" }, { value: "en", label: "English" }],
        s.language, v => { s.language = v as "auto" | Lang; saveNow(); p.applyLanguage(); this.refresh(); }) },      { name: T("开启输入提示", "Suggestions on"), desc: (platform.touch ? T("打字时在光标后显示灰色预测，键盘上方的「✓ 用它」收下，「不要」去掉", "Gray suggestions after the cursor while you type; “✓ Use it” and “No” are above the keyboard") : T(withKeys("打字时在光标后显示灰色预测，Tab 接受，Esc 忽略"), withKeys("Gray suggestions after the cursor while you type; Tab to accept, Esc to dismiss"))) + this.localWeek(),
        build: st => void st.addToggle(t => t.setValue(s.enabled).onChange(v => { void p.switchOn(v); })) },      { name: T("提示里显示什么", "What a suggestion shows"), desc: T("灰字下面要不要说明这条语法是什么意思、接受后是什么样子（公式渲染、列表、表格等）", "Whether below the gray text it explains the syntax and shows how it will look (rendered formulas, lists, tables…)"),
        build: st => addPicker(st, [{ value: "gray", label: T("只要灰字", "Gray text only") }, { value: "hints", label: T("灰字 + 说明", "Gray text + explanation") }, { value: "all", label: T("灰字 + 说明 + 预览", "Gray text + explanation + preview") }],
          shows, v => { s.showHints = v !== "gray"; s.showPreview = v === "all"; saveNow(); this.refresh(); }) },
      ...(platform.touch ? [toolbarRow(this.app)].filter((r): r is NonNullable<typeof r> => !!r) : []),
      { name: T("闯关练习", "Practice levels"),
        desc: T(`新手引导：${nLevels} 关，先是基础关，再是进阶关，每关学一件事。现在：${lv.level > nLevels ? "已通关" : lv.level <= 0 ? "还没开始" : `第 ${lv.level} 关`}`, `Getting started: ${nLevels} short levels, basics first, then advanced, one thing each. Now: ${lv.level > nLevels ? "all done" : lv.level <= 0 ? "not started" : `level ${lv.level}`}`),
        build: st => void st
          .addButton(b => b.setButtonText(T("开始 / 继续", "Start / continue")).setCta().onClick(() => void p.openPractice()))
          .addButton(b => b.setButtonText(T("从头再来", "Start over")).onClick(async () => {
            await p.restartPractice(); this.refresh();
          })) },      { name: T("我的习惯", "My habits"), desc: T("记住了你哪些习惯、学到哪了、你教的规则、不再提示的…可以单独删、导出到别的设备、或全部清空", "What has been learned about how you type, your progress, the rules you taught, hints you turned off…; forget items, move them to another device, or clear all"),
        build: st => void st.addButton(b => b.setButtonText(T("打开", "Open")).onClick(() => new HabitsModal(p, () => this.refresh()).open())) },
      ...aiRows(this),
      { name: T("高级", "Advanced"), heading: true, desc: T("按键、写公式、学习、AI 上下文、讨论记录、模型和程序路径、用量", "Keys, formulas, learning, AI context, kept discussions, model and program path, usage"),
        build: st => void st.addButton(b => b.setButtonText(this.advanced ? T("收起 ▴", "Fold ▴") : T("展开 ▾", "Open ▾")).onClick(() => { this.advanced = !this.advanced; this.refresh(); })) },
      ...(this.advanced ? this.advancedRows() : []),
    ];
  }

  /** Everything under 高级. */
  advancedRows(): Row[] {
    const p = this.plugin, s = this.ctx.settings;
    const saveNow = () => { void p.saveNow(); };
    return [
      ...this.keysRows(),
      ...(platform.touch ? [] : [{ name: T("写作时", "While writing"), heading: true }]),
      ...(platform.touch ? [] : [{ name: T("空行灯笼", "Empty-line lantern"), desc: T("光标停在空行时，左边出现一个淡淡的灯笼：点它插入标题、待办、表格、公式、链接，或问灯笼。开始打字就消失", "When the cursor rests on an empty line, a faint lantern shows on the left: click it to insert a heading, to-do, table, formula or link, or to ask the lantern. Gone as soon as you type"),
        build: (st: Setting) => void st.addToggle(t => t.setValue(s.lanternEntry).onChange(v => { s.lanternEntry = v; saveNow(); })) },
      { name: T("选中文字时的工具栏", "Toolbar for selected text"), desc: T("用鼠标选中文字、松开后，上面出现一排按钮：加粗、链接、转为公式、✦ 问灯笼…；用键盘选中时按灯笼键打开", "After selecting text with the mouse, a row of buttons shows above it: bold, link, formula, ✦ ask the lantern…; for a keyboard selection, press the lantern key"),
        build: (st: Setting) => void st.addToggle(t => t.setValue(s.selectionBar).onChange(v => { s.selectionBar = v; saveNow(); })) }]),
      { name: T("图片", "Pictures"), heading: true },
      { name: T("图片并排", "Pictures side by side"), desc: platform.touch ? T("写在同一行的几张图并排显示；屏幕太窄时上下排", "Pictures written on one line show side by side; one under the other when the screen is too narrow") : T("把一张图拖到另一张的左右两侧，两张就并排；拖中间的缝调宽度。笔记里只写普通的图片，关掉后内容不变", "Drag a picture to the left or right side of another one to put them side by side; drag the seam to set the widths. The note only holds ordinary pictures, and stays the same when this is off"),
        build: st => void st.addToggle(t => t.setValue(s.imageRows).onChange(v => { s.imageRows = v; saveNow(); imageRowsChanged(p.app, v); })) },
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
      { name: T("学习", "Learning"), heading: true },
      { name: T("从我的笔记里学", "Learn from my notes"), desc: T(`你打开或改过的笔记，会记住里面的公式、常用词和写法，打开头就用灰字补全（只在这台设备上，不上传）。已经从 ${p.learner.noteCount} 篇笔记记住 ${p.learner.size} 个公式`, `Notes you open or edit: their formulas, words and notation are remembered and completed from the first letters (this device only, never uploaded). ${p.learner.size} formulas from ${p.learner.noteCount} notes so far`),
        build: st => void st.addToggle(t => t.setValue(s.learnFromVault).onChange(v => { s.learnFromVault = v; saveNow(); void p.rebuildIndex().then(() => this.refresh()); })) },      { name: T("从我的选择里学", "Learn from my choices"), desc: T("记住你按 Tab 选了什么、选完又改成什么、在哪些说法后面写哪条公式，下次排在前面（只在这台设备上）。关掉后不再记新的，已经记住的照样用，在「我的习惯」里能看和删", "Remember what you pick with Tab, how you change it, and which formula you write after which words, so it comes first next time (this device only). Off: nothing new is kept; what is already kept is still used, and can be seen and removed in My habits"),
        build: st => void st.addToggle(t => t.setValue(s.learnHabits).onChange(v => { s.learnHabits = v; saveNow(); })) },      { name: T("选中文字时给建议", "Suggestions for selected text"), desc: T(withKeys("选中几行或一个算式，停一下，灰字会建议变成列表、表格、公式……按 Tab 用它，Esc 不要"), withKeys("Select some lines or plain math and pause: gray text offers a list, table, formula… Tab applies it, Esc says no")),
        build: st => void st.addToggle(t => t.setValue(s.selectionTips).onChange(v => { s.selectionTips = v; saveNow(); })) },      { name: T("写完的行有问题时画线", "Underline problems in lines you just wrote"), desc: T("离开刚写的一行时，如果它有能确定修法的小问题（比如 ##标题 少了空格），下面画一条线；光标放回去就给修法", "When you leave a line you just wrote and it has a small problem with a sure fix (like ##Title without a space), it gets underlined; put the cursor back for the fix"),
        build: st => void st.addToggle(t => t.setValue(s.underlineProblems).onChange(v => { s.underlineProblems = v; saveNow(); })) },
      { name: T("学会后隐藏说明", "Hide explanations once learned"), desc: T("同一条语法按 Tab 接受这么多次后，就不再显示说明（0 = 一直显示）", "After accepting the same thing this many times, stop explaining it (0 = always explain)"),
        build: st => void st.addText(t => t.setValue(String(s.fadeAfter)).onChange(v => { const n = parseInt(v); if (!isNaN(n) && n >= 0) { s.fadeAfter = n; saveNow(); } })) },      { name: T("练习笔记放在哪", "Practice note folder"),
        desc: T("练习笔记所在的文件夹。留空就放在 Obsidian 新建笔记的默认位置。改了以后点「挪过去」，原来那篇会被挪过去，不会多出一篇。", "Folder for the practice note. Leave empty to use Obsidian's default location for new notes. After changing it, click Move: the existing note is moved there, not copied."),
        build: st => void st
          .addText(t => t.setPlaceholder("TeX Lantern").setValue(s.practiceFolder).onChange(v => { s.practiceFolder = v; saveNow(); }))
          .addButton(b => b.setButtonText(T("挪过去", "Move")).onClick(() => void p.openPractice(true))) },      ...aiMoreRows(this),
    ];
  }
}
