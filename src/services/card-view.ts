// A card of 整理资料 while it is open (0.5.5, picture of 12-27): Obsidian's own properties, only laid out as a card
// (styles/76-papers.css), and under them 查看原文 and 继续讨论. A cell you changed says so: its sentences are from before.
// Nothing here is in the file; without the plugin the card is an ordinary note with the same words in it.
import { MarkdownView, Notice, type Plugin, type TFile } from "obsidian";
import type { EditorView } from "@codemirror/view";
import { addToBox, openBoxFor } from "../editor/ask-box";
import { T } from "../i18n";
import { aiOffFor } from "../context/privacy";
import { FIELDS, type Lang, cardLink } from "../papers/card";
import { cardText, docName, docText } from "../papers/cite";
import { roughly } from "../papers/many";
import { wholeOf } from "../papers/sections";
import { tokensTaken } from "../context/attached";
import { edited } from "../papers/edits";
import { isOutside, readLink, targetOf } from "../papers/link";
import { DocTexts, docOf, docTexts, setDocTexts } from "./doc-parts";
import { openSource } from "./outside";
import { lostLines } from "./card-lost";
import { lostPdf } from "./lost-pdf";
import type { Papers } from "./papers";
import type { Doc } from "./pdf-docs";
import { noteSum } from "../core/anchor";
import { type ReviewCtx, reviewButton, reviewRows } from "../editor/review-rows";
import { cardLines } from "../papers/card-lines";
import { rowName } from "../papers/names";
import { propsOf } from "./card-face";
import { layCard, unlayCards } from "./card-layout";
import { cardDesk } from "./card-review";
import { ReviewService } from "./review";
import type { TaskService } from "./task-service";

const ROW = "tl-card-acts", NO_DOC = () => T("原文现在读不到（可能被移动，或这台设备上没有）", "The document cannot be read right now (moved, or not on this device)");
export interface CardHost { app: Plugin["app"]; papers: Papers; /** 「复核」 asks through it, and opens the passages it found. */ tasks?: TaskService; /** 「重新读一遍」. */ again(doc: Doc): void; /** Is AI in use? */ on: () => boolean; aiOff: () => readonly string[] }

/** The parts of a document again, for an answer that rests on them: with the names its card has. */
function readDocs(p: Plugin, h: CardHost, docPath: (f: TFile, d: Record<string, unknown>) => string | null) {
  setDocTexts(new DocTexts(h.app, h.aiOff, async (doc, path) => {
    const pdf = await h.papers.open(doc);
    if (typeof pdf === "string") return null;
    try {
      if (isOutside(path) && !path.includes(pdf.id)) return null; // another content stands there now
      const card = h.papers.cards().find(c => docPath(c.file, c.data) === path), all = card ? (await h.papers.parts(pdf, true, () => false)).pages : [], whole = wholeOf(all);
      const text = card && all.length ? docText(card.data, whole ?? (await h.papers.parts(pdf, false, () => false)).send) : null;
      const every = card && all.length && !whole ? docText(card.data, wholeOf(all, Infinity) ?? all) : null;
      return text ? { text, whole: !!whole, pages: pdf.count, ...(every ? { every } : {}) } : null;
    } finally { pdf.close(); }
  }, async (doc, page, words, end) => {
    const pdf = await h.papers.open(doc);
    if (typeof pdf === "string") return "";
    try { return await pdf.spot(page, words, end); } finally { pdf.close(); }
  }));
  p.register(() => setDocTexts(null));
}

/** (gives back 「重新读一遍」 of a card, for its menu) */
export function registerCards(p: Plugin, h: CardHost): (card: TFile) => Promise<void> {
  const { app } = h, dataOf = (f: TFile | null) => (f ? propsOf(app, f) : undefined);
  const langOf = (d: Record<string, unknown>): Lang | undefined => (["zh", "en"] as const).find(l => FIELDS[l].source in d && FIELDS[l].id in d);
  /** What stands for its document where an answer rests on it. */
  const docPath = (f: TFile, d: Record<string, unknown>): string | null => { const to = cardLink(d); return to && (isOutside(to.link) ? to.link : app.metadataCache.getFirstLinkpathDest(to.link, f.path)?.path ?? null); };

  readDocs(p, h, docPath);
  /** …also when it has another name now. */
  const docNow = async (f: TFile, d: Record<string, unknown>) => { const to = cardLink(d); return docPath(f, d) ?? (to ? (await lostPdf(app, to.link))?.path ?? null : null); };
  const again = async (f: TFile) => {
    const d = dataOf(f), path = d && await docNow(f, d), doc = path ? await docOf(app, path) : null;
    if (doc) h.again(doc); else new Notice(NO_DOC(), 8000);
  };
  const talk = async (view: MarkdownView, f: TFile) => {
    const d = dataOf(f), path = d && await docNow(f, d), said = d && cardText(d);
    if (!d || !said) return;
    if (view.getMode() !== "source") await view.leaf.setViewState({ ...view.leaf.getViewState(), state: { ...view.getState(), mode: "source" } });
    const cm = (view.editor as unknown as { cm?: EditorView }).cm;
    if (!cm) return;
    const got = path ? await docTexts()?.full(path) ?? null : null;
    if (view.file !== f || !openBoxFor(cm, cm.state.doc.length, true)) return;
    const part = (at: string, name: string, words: string, size = "") => addToBox(cm, { ...(size ? { size } : {}), key: "own:" + at, path: at, name, heading: "", text: words, snippet: words.slice(0, 60), terms: [] });
    part(f.path, T("这张卡片", "This card"), said);
    if (got && path) part(path, T(`${docName(d)} 原文`, `${docName(d)}, the document`), got.text, (got.whole ? T(`全文 ${got.pages} 页`, `all ${got.pages} pages`) : T(`${got.pages} 页，太长，只带有关段落`, `${got.pages} pages, too long: only the parts that matter`)) + T(`，约 ${roughly(tokensTaken(got.text), true)} token`, `, about ${roughly(tokensTaken(got.text), false)} tokens`));
    else new Notice(NO_DOC() + T("，这次只带卡片上的内容。", ": only what the card says goes along."), 8000);
  };

  // 「复核」 of a card: the same second look as under an answer, of the lines AI wrote here
  const tasks = h.tasks, reviews = tasks ? new ReviewService(() => tasks.host, cardDesk({ app, docPath }), () => soon()) : null;
  const dress = (view: MarkdownView) => {
    const f = view.file, d = dataOf(f), l = d && langOf(d), boxes = Array.from(view.containerEl.querySelectorAll<HTMLElement>(".metadata-container"));
    for (const box of boxes) {
      const had = box.querySelector<HTMLElement>(`.${ROW}`);
      if (!f || !d || !l) { had?.remove(); box.querySelectorAll("[data-tl-yours]").forEach(e => e.removeAttribute("data-tl-yours")); unlayCards(box); continue; }
      const mine = new Set((d[FIELDS[l].check] ? edited(d, l) : []).map(k => FIELDS[l][k].toLowerCase())); // (a card without its marks: nothing is known of who wrote what)
      box.querySelectorAll<HTMLElement>(".metadata-property").forEach(e => {
        const yours = mine.has(rowName(e.dataset.propertyKey)) && e.dataset.propertyKey !== FIELDS[l].topic;
        if (yours) e.setAttribute("data-tl-yours", T("你改过，下面的原文依据是改之前的", "Changed by you: the sentences quoted below are from before")); else e.removeAttribute("data-tl-yours");
      });
      layCard(box, d, l);
      // An empty cell says why: not found by AI in what it read, or left to you
      box.querySelectorAll<HTMLElement>(".metadata-property .metadata-input-longtext").forEach(e => {
        const k = rowName(e.closest<HTMLElement>(".metadata-property")?.dataset.propertyKey), f_ = FIELDS[l];
        e.setAttribute("data-tl-ph", "");
        if (k === f_.use.toLowerCase()) e.setAttribute("placeholder", T("留给你写，AI 不会动这里", "Yours to write; AI never touches it")); else if ([f_.question, f_.finding, f_.method, f_.limits].some(x => x.toLowerCase() === k)) e.setAttribute("placeholder", T("在读过的几页里，没有找到核对得上的原文", "Nothing in the pages read that holds up"));
      });
      const ai = h.on() && !aiOffFor(f.path, h.aiOff()), said = cardLines(d, l).text, key = `${f.path}|${ai}|${T("zh", "en")}|${noteSum(said)}`;
      lost.look(f, d); lost.line(box.querySelector<HTMLElement>('.metadata-property[data-tl-at="1"]'), f);
      if (had?.dataset.key === key && had === box.lastElementChild) continue;
      had?.remove();
      const row = box.createDiv({ cls: ROW, attr: { "data-key": key } }), button = (text: string, cls: string, run: () => void) => row.createEl("button", { text, cls, attr: { type: "button" } }).addEventListener("click", run);
      button(T("查看原文", "Open the document"), "", () => { const v = dataOf(f)?.[FIELDS[l].source], to = typeof v === "string" ? readLink(v) : null; if (to) void openSource(app, targetOf(to), f.path); });
      const look: ReviewCtx | null = ai && reviews && tasks && said ? { talk: 0, id: f.path, answer: said, host: reviews, sources: tasks.sources, chosen: () => [], card: true } : null;
      if (look) reviewButton(row, look);
      if (ai) { button(T("继续讨论", "Go on asking"), "mod-cta", () => void talk(view, f)); button(T("重新读一遍", "Read it again"), "", () => void again(f)); }
      if (look) reviewRows(row, box, look);
    }
  };
  let t = 0;
  const all = () => { for (const leaf of app.workspace.getLeavesOfType("markdown")) if (leaf.view instanceof MarkdownView) dress(leaf.view); };
  const soon = () => { window.clearTimeout(t); t = window.setTimeout(all, 60); }, lost = lostLines(p, soon);
  p.registerEvent(app.workspace.on("layout-change", soon));
  p.registerEvent(app.workspace.on("active-leaf-change", soon));
  p.registerEvent(app.workspace.on("file-open", soon));
  p.registerEvent(app.metadataCache.on("changed", f => { if (app.workspace.getLeavesOfType("markdown").some(l => l.view instanceof MarkdownView && l.view.file === f)) soon(); }));
  app.workspace.onLayoutReady(soon);
  p.register(() => { window.clearTimeout(t); activeDocument.querySelectorAll(`.${ROW}`).forEach(e => e.remove()); activeDocument.querySelectorAll("[data-tl-yours]").forEach(e => e.removeAttribute("data-tl-yours")); unlayCards(activeDocument); activeDocument.querySelectorAll("[data-tl-ph]").forEach(e => { e.removeAttribute("placeholder"); e.removeAttribute("data-tl-ph"); }); });
  return again;
}
