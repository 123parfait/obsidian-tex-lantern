// The "AI context" part of the settings page: what a request says about its note, and the places where AI is off.
import type { AiCtx, AppCtx } from "../plugin-context";
import type { AboutOpts } from "../context/identity";
import { folderRule, readRules } from "../context/privacy";
import { T } from "../i18n";
import { visionKey } from "../services/image-load";
import { visionCheck } from "../services/vision-check";
import type { Row } from "./row";

export interface ContextRowsHost { readonly ctx: AiCtx & AppCtx; refresh(): void }

export function contextRows(tab: ContextRowsHost): Row[] {
  const p = tab.ctx, s = p.settings;
  const save = () => { void p.saveNow(); };
  const t = s.askTrigger;
  const rows: Row[] = [{ name: T("AI 上下文", "AI context"), heading: true, desc: T(
    `发给 AI 的有：你写的要求、这一整篇笔记（代码块也在内；很长的笔记发提问处前 9000 字、后 3000 字）、「笔记范围」列出的其他笔记段落、同一个讨论里前面几轮的问答，以及下面打开的几项。选中文字提问时，笔记里只发选中的那一段。停顿后自动猜公式只发光标前最多 300 字，不会在代码块和属性区里自动发送。图片只在 ${t}${t.slice(-1)}（深度）时才带，发之前会先告诉你。`,
    `What goes to AI: your request, this whole note (code blocks too; of a very long note, 9,000 characters before and 3,000 after the place you ask at), the passages of other notes listed under “Reads”, the earlier rounds of the same discussion, and what is turned on below. Asking about selected text sends only that part of the note. A formula guessed by itself after a pause sends at most 300 characters before the cursor, and never starts in code blocks or properties. Pictures only go with ${t}${t.slice(-1)} (deep), and you are told before they are sent.`) }];
  const toggle = (key: keyof AboutOpts, name: [string, string], desc: [string, string]) => rows.push({ name: T(...name), desc: T(...desc),
    build: st => void st.addToggle(x => x.setValue(s.aiContext[key]).onChange(v => { s.aiContext[key] = v; save(); })) });
  toggle("title", ["笔记标题", "Note title"], ["让 AI 知道这篇笔记叫什么", "Tells AI what the note is called"]);
  toggle("headings", ["所在的标题", "Headings above"], ["请求上面的各级标题，比如「第二章 › 实验方法」", "The headings the request stands under, like “Chapter 2 › Method”"]);
  toggle("tags", ["标签", "Tags"], ["笔记里的 #标签 和属性里的 tags", "The note's #tags and the tags property"]);
  toggle("folder", ["文件夹路径", "Folder path"], ["笔记放在哪个文件夹（默认不发）", "Which folder the note is in (off by default)"]);
  toggle("props", ["其他属性", "Other properties"], ["笔记顶部的其他属性，比如 date、author（默认不发）", "The other properties at the top of the note, like date or author (off by default)"]);
  const deepKey = t + t.slice(-1);
  rows.push({ name: T("附近的图片", "Pictures nearby"),
    desc: T(`${deepKey} 时，请求附近最多 3 张存在仓库里的图片（PNG、JPEG、WebP）可以一起发给 AI。网络图片不会下载，也不会发。`,
      `With ${deepKey}, up to 3 pictures stored in the vault near the request (PNG, JPEG, WebP) can go to AI with it. Pictures from the web are never downloaded or sent.`),
    build: st => void st.addDropdown(x => x.addOption("ask", T("每次先问我", "Ask me each time")).addOption("always", T("总是带上", "Always send them")).addOption("never", T("从不带", "Never send them"))
      .setValue(s.aiImages).onChange(v => { s.aiImages = v === "always" || v === "never" ? v : "ask"; save(); })) });
  rows.push({ name: T("检测看图能力", "Check: can it see pictures"),
    desc: T("给现在用的 AI 发一张很小的纯色测试图，问它是什么颜色（会用一点点额度）。看不了图的 AI 不会收到你的图片。", "Sends one tiny single-colour test picture to the AI in use and asks its colour (uses a tiny bit of quota). An AI that cannot see pictures is never sent yours."),
    build: st => {
      const seen = s.aiVision[visionKey(s)];
      if (seen !== undefined) st.setDesc(st.descEl.textContent + (seen ? T("　上次结果：能看图", "   Last result: it can") : T("　上次结果：看不了图", "   Last result: it cannot")));
      st.addButton(b => b.setButtonText(T("检测", "Check")).onClick(async () => {
        b.setDisabled(true).setButtonText(T("检测中…", "Checking…"));
        await visionCheck({ settings: s, ask: (prompt, how) => p.aiService.client.ask(prompt, how), key: () => visionKey(s), save }, line => { st.setDesc(line); });
        b.setDisabled(false).setButtonText(T("检测", "Check"));
      }));
    } });
  rows.push({ name: T("提问前先查论文", "Look in your papers first"),
    desc: T(`有资料卡片时，每次 ${deepKey} 提问都先在这台电脑上查这些论文的全文，只带上有关的段落。每次多一次很小的 AI 请求（问该找哪些词）。关掉以后，只有加出处和问到论文时才查。`, `With cards of your sources there, every ${deepKey} question first searches the full text of those papers on this computer; only the passages that matter go along. Each time one small AI request more (for the words to look for). Off: only when you ask for a source or about papers.`),
    build: st => void st.addToggle(x => x.setValue(s.papersFirst).onChange(v => { s.papersFirst = v; save(); })) });
  rows.push({ name: T("资料卡片放在哪个文件夹", "Folder for the cards of your sources"),
    desc: T("「整理资料」做的卡片和表格放在这里。已有的卡片不会自己搬过来。", "Where the cards and the table of your sources are kept. Cards you have already are not moved."),
    build: st => void st.addText(x => x.setPlaceholder(T("我的资料/卡片", "My sources/Cards")).setValue(s.paperFolder).onChange(v => { const to = v.trim().replace(/^\/+|\/+$/g, ""); if (!to.split("/").includes("..")) { s.paperFolder = to; save(); } })) });
  return rows;
}

/** The folders and notes where AI is off (first screen of the settings). */
export function offPathsRow(tab: ContextRowsHost): Row {
  const p = tab.ctx, s = p.settings, t = s.askTrigger;
  const save = () => { void p.saveNow(); };
  return { name: T("这些地方不用 AI", "No AI in these places"),
    desc: T(`一行一个文件夹或笔记，比如 日记/ 或 私人/*.md。这些地方打 ${t} 不会发给 AI，本地补全照常。`, `One folder or note per line, like Diary/ or Private/*.md. Here ${t} sends nothing to AI; local suggestions still work.`),
    build: st => {
      let area: { setValue(v: string): unknown } | null = null;
      st.addTextArea(x => { area = x; x.setPlaceholder(T("日记/", "Diary/")).setValue(s.aiOffPaths.join("\n")).onChange(v => { s.aiOffPaths = readRules(v); save(); }); });
      st.addButton(b => b.setButtonText(T("添加当前文件夹", "Add the current folder")).onClick(() => {
        const rule = folderRule(p.app.workspace.getActiveFile()?.path ?? "");
        if (!rule || s.aiOffPaths.includes(rule)) return;
        s.aiOffPaths = [...s.aiOffPaths, rule];
        area?.setValue(s.aiOffPaths.join("\n"));
        save();
      }));
    } };
}
