// The AI part of 高级 on the settings page (0.5.2): what a request says about its note, the kept discussions, how many
// requests at once, the program's own model and path, the start of a request, what is sent, and today's numbers.
import { getProvider } from "../ai/providers";
import { addPicker } from "./picker";
import { platform } from "../platform";
import { BUDGETS, KEEP_DAYS_MAX, PARALLEL_API_MAX, PARALLEL_CLI_MAX, aiShown, capOf, parallelFor, triggerProblem } from "./settings";
import { limitsFor } from "../tasks/types";
import { usageLines } from "./usage-text";
import { T, withKeys } from "../i18n";
import type { Row } from "./row";
import type { RowsHost } from "./ai-rows";
import { whatSentRow } from "./api-rows";
import { nearby } from "../ai/providers/openai";
import { modelRow } from "./model-row";
import { contextRows } from "./context-rows";
import { PANEL_HEIGHT_KEY } from "../editor/panel-dom";
import { VAULT_FOLDER, exportTalks, moveTalks, pickImport, storeOf } from "../services/talk-store";
import { forgetAllReviews } from "../editor/review-keep";
import { LAMP_SHOWS, type LampShow, lampShowLabel, redrawLamps } from "../editor/lamps";

/** Days a discussion may be kept, as offered (any other number from older settings is shown as it is). */
const KEEP_CHOICES = [0, 7, 30, 90, 365, KEEP_DAYS_MAX];

export function aiMoreRows(tab: RowsHost): Row[] {
  const p = tab.ctx, s = p.settings;
  const save = () => { void p.saveNow(); };
  const shown = aiShown(s), provider = shown === "off" ? undefined : getProvider(shown), on = !!provider && s.aiBudget !== "local";
  const t = s.askTrigger, deep = t + t.slice(-1);
  const rows: Row[] = provider ? contextRows(tab) : [];
  rows.push({ name: T("讨论", "Discussions"), heading: true });
  const days = (n: number) => (n === 0 ? T("不保存", "Not kept") : n >= KEEP_DAYS_MAX ? T("一直保留（默认）", "Always (default)") : T(`${n} 天`, `${n} days`));
  rows.push({ name: T("讨论记录保存多久", "Keep discussions for"),
    desc: T(`${t} 和 ${deep} 讨论的问和答、提问位置前后的一小段文字，只存在你自己的设备上（位置见下一行；不进笔记，不发给 AI，「这些地方不用 AI」里的笔记从不保存）。重新打开笔记时，找得到提问的位置就能接着聊；命令「最近的讨论」可以搜和跳过去。默认一直保留，不会因为记录多就自动删掉；记录很多时会提醒你备份。`,
      `The questions and answers of ${t} and ${deep} discussions, with a little text around where you asked, are kept only on your own devices (where: next row; never in a note, never sent to AI, never for notes where AI is off). Reopen a note and, while the place you asked can be found, the discussion goes on; the command “Recent discussions” searches them and jumps there. Kept for good by default: none is removed for being many; when there are a lot, you are reminded to back them up.`),
    build: st => {
      addPicker(st, [...new Set([...KEEP_CHOICES, s.talkKeepDays])].sort((a, b) => a - b).map(n => ({ value: String(n), label: days(n) })), String(s.talkKeepDays), v => {
        s.talkKeepDays = Number(v); save(); tab.refresh();
      });
      st.addButton(b => b.setButtonText(T("全部清空", "Clear all")).setClass("mod-warning").onClick(async () => {
        b.setDisabled(true); await p.tasks.history.clear(); b.setButtonText(T("已清空", "Cleared"));
      }));
    } });
  const store = p.tasks?.host ? storeOf(p.tasks.host) : undefined;
  if (store) rows.push({ name: T("讨论记录存在哪里", "Where discussions are kept"),
    desc: T(`默认在这台设备的插件文件夹里。选「笔记库里」就放进笔记库的「${VAULT_FOLDER}」文件夹：跟着笔记库同步到别的设备，删掉插件也还在（是数据文件，不是笔记，正文里没有）。换的时候先写到新地方，写好了才删旧的。`,
      `By default in the plugin's folder on this device. “In the vault” puts them in the vault folder “${VAULT_FOLDER}”: they go wherever your vault goes and stay if the plugin is removed (data files, not notes; nothing in your notes). Moving writes the new place first and only then removes the old files.`),
    build: st => void addPicker(st, [{ value: "", label: T("这台设备的插件文件夹（默认）", "Plugin folder on this device (default)") }, { value: s.talkFolder || VAULT_FOLDER, label: T(`笔记库里：${s.talkFolder || VAULT_FOLDER}`, `In the vault: ${s.talkFolder || VAULT_FOLDER}`) }], s.talkFolder,
      v => { void moveTalks(p.tasks.history, store, s, v, () => p.saveNow()).then(() => tab.refresh()); }) });
  rows.push({ name: T("备份讨论记录", "Back up discussions"),
    desc: T("导出讨论记录：所有讨论写进笔记库最上层的一个备份文件，能原样恢复（问和答、时间、读没读过、在笔记里的位置）。从备份导入：读回这样的文件，一样的跳过，和你这里不一样的由你选，不会悄悄覆盖。换电脑、重装之前用。想要能直接读、能改的文字，在讨论的 ⋯ 里选「保存为笔记」。",
      "Export discussions: every discussion into one backup file at the top of your vault that restores them as they were (questions and answers, times, read or not, where in the note). Import from a backup: read such a file back; identical ones are skipped, ones that differ from yours are yours to choose, nothing is overwritten quietly. For a new computer or a reinstall. For text to read and edit, use “Save as note” in a discussion's ⋯."),
    build: st => {
      st.addButton(b => b.setButtonText(T("导出讨论记录", "Export discussions")).onClick(() => void exportTalks(p.app, p.tasks.history)));
      st.addButton(b => b.setButtonText(T("从备份导入…", "Import from a backup…")).onClick(() => pickImport(p.app, p.tasks.history)));
    } });
  rows.push({ name: T("讨论标记（灯痕）", "Discussion marks"),
    desc: T("提问的地方行尾的一盏小灯笼：紫色亮着在想、绿色有新回答、空心灰色已读、橙色带 ! 没写成、灰色熄灭已停止。点一下打开讨论，再点收起。只画在编辑界面上，不进笔记，复制、打印、导出都没有。",
      "A small lantern at the end of the line where you asked: lit purple thinking, green new answer, hollow gray read, orange with ! failed, gray and unlit stopped. Click to open the discussion, again to fold it. Only drawn in the editor: never in your note, never copied, printed or exported."),
    build: st => void addPicker(st, LAMP_SHOWS.map(v => ({ value: v, label: lampShowLabel(v) })), s.lampShow, v => { s.lampShow = v as LampShow; save(); redrawLamps(p.tasks.places.views); }) });
  rows.push({ name: T("AI 痕迹", "AI traces"), heading: true });
  rows.push({ name: T("记录 AI 写入的内容", "Keep a record of what AI writes in"),
    desc: T("AI 写进笔记的字（插入的回答、审阅里接受的修改）记下来自哪条讨论、当时的要求和位置，只存在你自己的设备上。平时看不到；命令「查看 AI 痕迹」才显示。只代表插件记录到的操作，不能用来判断谁写的。「这些地方不用 AI」里的笔记不会新增记录。",
      "The words AI writes into a note (answers put in, changes taken in a review) are noted with the discussion they came from, what was asked and where they are, only on your own devices. Not shown unless you run “Show AI traces”. They only say what the plugin saw; they do not tell who wrote a text. Notes where AI is off get no new records."),
    build: st => void st.addToggle(x => x.setValue(s.traceKeep).onChange(v => { s.traceKeep = v; save(); })) });
  rows.push({ name: T("保存改写前的原文", "Keep the text before a rewrite"),
    desc: T("开启后可以随时对照 AI 修改前后；被删除或替换的文字也可能保存在插件数据和备份中。默认关闭：审阅时照样能对照，审完就不留。",
      "Turned on, you can compare before and after any time; text deleted or replaced may then also be kept in the plugin's data and in backups. Off by default: you can still compare while reviewing, nothing is kept after."),
    build: st => void st.addToggle(x => x.setValue(s.traceBefore).onChange(v => { s.traceBefore = v; save(); })) });
  rows.push({ name: T("清除 AI 痕迹", "Clear AI traces"), desc: T("删掉所有「AI 写入」的记录（和保存的原文）。讨论本身和正文都不动。", "Deletes every record of what AI wrote in (and kept old text). Discussions and your notes stay as they are."),
    build: st => void st.addButton(b => b.setButtonText(T("清除", "Clear")).setClass("mod-warning").onClick(() => {
      b.setDisabled(true); p.tasks.history.store.clearAdopts(); forgetAllReviews(); p.tasks.history.saveSoon(true); b.setButtonText(T("已清除", "Cleared"));
    })) });
  rows.push({ name: T("并排面板的高度", "Height of the side-by-side panel"), desc: T("拖面板上边可以改高度，这台设备会记住。点这里回到默认（编辑器的四分之一）。", "Drag the panel's top edge to change it; this device remembers. Click to go back to the default (a quarter of the editor)."),
    build: st => void st.addButton(b => b.setButtonText(T("回到默认", "Default")).onClick(() => { window.localStorage.removeItem(PANEL_HEIGHT_KEY); b.setDisabled(true); })) });
  if (on) rows.push(parallelRow(tab));
  const cap = provider ? BUDGETS[s.aiBudget].cap : 0;
  if (cap) rows.push({ name: T("每天自己发的请求不设上限", "No daily cap on requests sent by itself"),
    desc: T(`默认每天最多 ${cap} 次，到了就只用本地补全。打开后不限次数，额度用得更快。你自己按 Tab 发的请求本来就不计数。`, `By default at most ${cap} a day, then only local suggestions. Turned on, there is no limit and quota goes faster. Requests you send with Tab never counted.`),
    build: st => void st.addToggle(x => x.setValue(s.aiNoCap).onChange(v => { s.aiNoCap = v; save(); tab.refresh(); })) });
  rows.push({ name: T("AI 其他", "AI, more"), heading: true });
  if (provider && !provider.http) {
    if (!provider.advanced) rows.push(modelRow(p, provider, () => p.modelList(provider), () => { /* drawn with the page */ }),
      modelRow(p, provider, () => p.modelList(provider), () => { /* drawn with the page */ }, true));
    rows.push({ name: T("程序路径", "Program path"), desc: T(`一般留空，会自动找到 ${provider.name}（「检测」会显示找到的是哪一个）`, `Usually empty: ${provider.name} is found automatically (Check shows which one)`),
      build: st => void st.addText(x => x.setPlaceholder(T("自动", "auto")).setValue(s.aiCommand).onChange(v => { s.aiCommand = v.trim(); save(); p.ai.stop(); })) });
  }
  if (platform.cli) rows.push({ name: T("AI 引导", "AI setup"), desc: T("一步步找到并接好这台电脑上的 AI 程序", "Step by step: find and connect an AI program on this computer"),
    build: st => void st.addButton(b => b.setButtonText(T("打开", "Open")).onClick(() => p.openAiSetup(() => tab.refresh()))) });
  rows.push({ name: T("让 AI 写的开头", "Start of a request to AI"), desc: withKeys(T(`打 ${s.askTrigger} 打开请求「插入内容」，写下想要的东西（比如 三阶矩阵、对上式求导），按 Enter。本地会的直接给，不会的才问 AI。多打一个（${s.askTrigger}${s.askTrigger.slice(-1)}）是「讨论问题」：AI 看着这篇笔记多想一会儿。问题只写在请求里，不进正文。选中文字再打它，就是改这段文字`, `Type ${s.askTrigger} to open a request “Insert”, write what you want (like 3x3 matrix or derivative of the formula above) and press Enter. What TeX Lantern knows comes right away; only the rest goes to AI. One more sign (${s.askTrigger}${s.askTrigger.slice(-1)}) is “Ask”: AI reads this note and thinks longer. The question stays in the request, never in your note. Typed on selected text, it changes that text`)),
    build: st => {
      const desc = st.descEl.textContent ?? "";
      st.addText(t => t.setValue(s.askTrigger).onChange(v => {
        const bad = triggerProblem(v.trim());
        st.setDesc(bad ? "✗ " + T(bad[0], bad[1]) : desc);
        if (!bad) { s.askTrigger = v.trim(); save(); }
      }));
    } });
  if (provider?.http) rows.push(whatSentRow(nearby(s.aiBaseUrl.trim())));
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
