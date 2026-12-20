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
import { modelRow } from "./model-row";
import { contextRows } from "./context-rows";
import { PANEL_HEIGHT_KEY } from "../editor/panel-dom";

/** Days a discussion may be kept, as offered (any other number from older settings is shown as it is). */
const KEEP_CHOICES = [0, 7, 30, 90, KEEP_DAYS_MAX];

export function aiMoreRows(tab: RowsHost): Row[] {
  const p = tab.ctx, s = p.settings;
  const save = () => { void p.saveNow(); };
  const shown = aiShown(s), provider = shown === "off" ? undefined : getProvider(shown), on = !!provider && s.aiBudget !== "local";
  const t = s.askTrigger, deep = t + t.slice(-1);
  const rows: Row[] = provider ? contextRows(tab) : [];
  rows.push({ name: T("讨论", "Discussions"), heading: true });
  const days = (n: number) => (n === 0 ? T("不保存", "Not kept") : T(`${n} 天`, `${n} days`));
  rows.push({ name: T("讨论记录保存多久", "Keep discussions for"),
    desc: T(`${deep} 讨论的问和答只存在这台设备的插件文件夹里（不进笔记，不发给 AI，「这些地方不用 AI」里的笔记从不保存）。重新打开笔记时，${deep} 那一行还在就能接着聊；命令「最近的讨论」可以搜和跳过去。`,
      `The questions and answers of ${deep} discussions are kept only in the plugin's folder on this device (never in a note, never sent to AI, never for notes where AI is off). Reopen a note and, while its ${deep} line is there, the discussion goes on; the command “Recent discussions” searches them and jumps there.`),
    build: st => {
      addPicker(st, [...new Set([...KEEP_CHOICES, s.talkKeepDays])].sort((a, b) => a - b).map(n => ({ value: String(n), label: days(n) + (n === 30 ? T("（默认）", " (default)") : "") })), String(s.talkKeepDays), v => {
        s.talkKeepDays = Number(v); save(); tab.refresh();
      });
      st.addButton(b => b.setButtonText(T("全部清空", "Clear all")).setClass("mod-warning").onClick(async () => {
        b.setDisabled(true); await p.tasks.history.clear(); b.setButtonText(T("已清空", "Cleared"));
      }));
    } });
  rows.push({ name: T("并排面板的高度", "Height of the side-by-side panel"), desc: T("拖面板上边可以改高度，这台设备会记住。点这里回到默认（编辑器的一半）。", "Drag the panel's top edge to change it; this device remembers. Click to go back to the default (half the editor)."),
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
  rows.push({ name: T("让 AI 写的开头", "Start of a request to AI"), desc: withKeys(T(`打 ${s.askTrigger} 再写想要的东西（比如 ${s.askTrigger}三阶矩阵、${s.askTrigger}对上式求导），按 Tab。本地会的直接给，不会的才问 AI。多打一个（${s.askTrigger}${s.askTrigger.slice(-1)}）是深度分析：AI 多想一会儿，只在按 Tab 时发出。选中文字再打它，就是改这段文字`, `Type ${s.askTrigger} then what you want (like ${s.askTrigger}3x3 matrix or ${s.askTrigger}derivative of the formula above) and press Tab. What TeX Lantern knows comes right away; only the rest goes to AI. One more sign (${s.askTrigger}${s.askTrigger.slice(-1)}) is a deep request: AI thinks longer, sent only by Tab. Typed on selected text, it changes that text`)),
    build: st => {
      const desc = st.descEl.textContent ?? "";
      st.addText(t => t.setValue(s.askTrigger).onChange(v => {
        const bad = triggerProblem(v.trim());
        st.setDesc(bad ? "✗ " + T(bad[0], bad[1]) : desc);
        if (!bad) { s.askTrigger = v.trim(); save(); }
      }));
    } });
  if (provider?.http) rows.push(whatSentRow());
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
