// 整理资料, one document (0.5.5): from the click to its card. Read, looked at, saved; you can go on writing meanwhile.
import { type App, Platform, type TFile } from "obsidian";
import { aiErrorText } from "../i18n/ai-errors";
import { T } from "../i18n";
import type { Quote } from "../papers/check";
import { targetOf } from "../papers/link";
import { noteTrouble } from "../platform/trouble";
import { PaperModal, type PaperAct, type PaperState } from "../ui/paper-modal";
import { openSource } from "./outside";
import type { Papers, Result, Trouble } from "./papers";
import type { Tell } from "./papers-many-open";
import type { Doc } from "./pdf-docs";
import type { PdfFile, PdfTrouble } from "./pdf-file";

export const TROUBLE: Record<Exclude<Trouble | PdfTrouble, "no-ai" | "stopped">, () => string> = {
  "off": () => T("这份资料所在的文件夹关了 AI，没有读", "AI is off in the folder of this document: it was not read"),
  "no-reader": () => T("这个版本的 Obsidian 读不了 PDF，请先更新 Obsidian", "This Obsidian cannot read PDFs: update it first"),
  "password": () => T("这份 PDF 有密码，打不开，没有读", "This PDF has a password: it could not be opened"),
  "broken": () => T("这份 PDF 打不开，文件可能坏了，或还没同步完", "This PDF cannot be opened: it may be damaged, or not synced yet"),
};
/** The windows that went away (reading on, not saved yet, or while you look at the document): the last one comes back first. */
const waiting: { path: string; open: () => void }[] = [];
export const oneWaiting = (): (() => void) | null => waiting[waiting.length - 1]?.open ?? null;
/** One document, from the click to its card. */
export async function collect(app: App, papers: Papers, tell: Tell, file: Doc, /** Asked for on its card: read at once. */ now = false) {
  const there = waiting.find(w => w.path === file.path);
  if (there) { there.open(); return; }
  let state: PaperState = { is: "reading", say: T("正在打开…", "Opening…") }, stop: () => void = () => {}, over: TFile | undefined, left = false, away = false, pdf: PdfFile | null = null, last: Result | null = null, quiet: () => void = () => {};
  let modal: PaperModal;
  const back = () => { quiet(); const i = waiting.findIndex(w => w.open === window_); if (i >= 0) waiting.splice(i, 1); }, aside = () => { back(); away = true; waiting.push({ path: file.path, open: window_ }); };
  const window_ = () => { back(); away = false; modal = new PaperModal(app, file.name, state, acts); modal.open(); };
  /** It goes on without its window: said beside the light, a click brings it back (user 12-28: a click beside the window had stopped it without a word). */
  const say = () => {
    quiet();
    const s = state;
    if (s.is === "reading" && s.saving) return;
    if (s.is === "reading") { if (!Platform.isMobile) quiet = tell(T(`「${file.name}」还在读，点这里看进度，也可以停止`, `“${file.name}” is still being read: click to see how far it is, or to stop it`), T("正在读资料", "Reading a source"), window_, true); return; }
    quiet = tell(s.is === "ready" ? T(`「${file.name}」整理好了，还没保存，点这里看卡片`, `“${file.name}” is ready, not saved yet: click to see its card`) : `${file.name}：${s.say}`, s.is === "ready" ? T("资料整理好了", "Source ready") : T("资料没整理成", "Source not read"), window_);
  };
  const show = (s: PaperState) => {
    const was = state.is;
    state = s;
    if (left) return;
    if (!away) modal.show(s); else if (s.is !== was || s.is !== "reading") say();
  };
  const said = (words: string, ...a: PaperAct[]) => show({ is: "said", say: words, acts: a.length ? a : [{ text: T("知道了", "OK"), run: () => end() }] });
  const end = () => { left = true; back(); stop(); pdf?.close(); };
  const reopen = (run: () => void) => { left = false; window_(); run(); };
  const ready = (r: Result) => { last = r; show({ is: "ready", r, over: !!over, like: over ? "" : papers.like(r) }); };
  /** A further reading that came to nothing: what was read before is still there. */
  const before = (): PaperAct[] => { const r = last; return r ? [{ text: T("看刚才读好的", "What was read before"), run: () => reopen(() => ready(r)) }] : []; };
  const read = async (all = false) => {
    // (what was read before and is not saved yet is not thrown away: the next reading adds to it)
    const old = papers.sofar(state.is === "ready" ? state.r : last, over);
    show({ is: "reading", say: T("正在读…", "Reading…") });
    try {
      const r: Result | Trouble = await papers.read(file, pdf!, { all, old, step: say => show({ is: "reading", say }), onStop: f => { stop = f; } });
      if (r === "stopped") return;
      if (r === "no-ai") { if (last) { ready(last); return; } end(); modal.close(); return; } // (said why by itself)
      if (typeof r === "string") { said(TROUBLE[r](), ...before()); return; }
      if (r.wrong.length) noteTrouble("papers", r.wrong.join("; ").slice(0, 300));
      ready(r);
    } catch (e) {
      const code = e instanceof Error ? e.message : String(e);
      said(aiErrorText(code), { text: T("再试一次", "Try again"), run: () => reopen(() => void read(all)) }, ...before());
    }
  };
  const acts = {
    accept: () => {
      if (state.is !== "ready") return;
      const r = state.r;
      show({ is: "reading", say: T("正在保存…", "Saving…"), saving: true });
      // (said in the window you are looking at, never at the top right: user 12-27)
      void papers.save(r, over).then(card => {
        last = null;
        const say = over ? T(`卡片「${card.basename}」已更新`, `Card “${card.basename}” is up to date`) : T(`卡片已保存：${card.basename}`, `Card saved: ${card.basename}`), open = () => { end(); void app.workspace.getLeaf("tab").openFile(card); };
        if (away) { end(); quiet = tell(say, T("卡片存好了", "Card saved"), open); }
        else said(say, { text: T("打开卡片", "Open the card"), run: open }, { text: T("完成", "Done"), run: end });
      }, (e: unknown) => { noteTrouble("papers", e); if (away) window_(); said(T("卡片没写成，什么都没有改。", "The card could not be written, nothing was changed."), { text: T("再试一次", "Try again"), run: () => reopen(() => ready(r)) }); });
    },
    all: () => void read(true), again: () => void read(), 
    away: () => { if (left) return; if (state.is === "said") { if (!last) { end(); return; } state = { is: "ready", r: last, over: !!over, like: "" }; } aside(); say(); },
    stop: () => { stop(); const r = state.is === "reading" ? last : null; if (r) reopen(() => ready(r)); else end(); },
   
    see: (q?: Quote) => { aside(); if (pdf) void openSource(app, targetOf({ link: papers.link(file, pdf.id), page: q?.page ?? 1, spot: q?.spot })); quiet = tell(T("看完了点这里，回到这张卡片", "Click here to come back to the card"), T("回到卡片", "Back to the card"), window_); },
  };
  window_();
  const got = await papers.open(file).catch(() => "broken" as const);
  if (left) { if (typeof got !== "string") got.close(); return; }
  if (typeof got === "string") { said(TROUBLE[got === "off" ? "no-reader" : got]()); return; }
  pdf = got;
  const had = papers.known(pdf.id, file.path);
  if (had) {
    over = had.card.file;
    const card = { text: T("打开卡片", "Open its card"), run: () => { end(); void app.workspace.getLeaf("tab").openFile(had.card.file); } }, redo = { text: had.is === "same" ? T("重新读一遍", "Read it again") : T("重新核对", "Compare again"), run: () => reopen(() => void read()) };
    if (had.is === "empty" || (now && had.is !== "yours")) { await read(); return; }
    if (had.is === "yours") { said(T(`这份已经有一张你自己写的卡片：${had.card.file.basename}`, `It has a card you wrote yourself: ${had.card.file.basename}`), card); return; }
    if (had.is === "same") said(T(`这份已经在表里了：${had.card.file.basename}`, `It is in your sources already: ${had.card.file.basename}`), card, redo);
    else said(T(`原文变了，要重新核对：${had.card.file.basename}`, `The document was changed, its card has to be compared again: ${had.card.file.basename}`), redo, card);
    return;
  }
  await read();
}
