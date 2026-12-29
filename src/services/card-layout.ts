// How a card of 整理资料 is laid out while it is open (version 2; user 12-28): the result, the numbers and 我的笔记 at
// the top, every other part folded on a line of its own that says how much is in it, a part with nothing in it not
// shown. Only marks on Obsidian's own rows of properties (styles/76-papers.css draws by them): nothing is moved in the
// file, and without the plugin the same properties stand there as an ordinary list.
import { T } from "../i18n";
import { type Fields, FIELDS, type Lang } from "../papers/card";
import { readLink } from "../papers/link";
import { rowName } from "../papers/names";
import { bare } from "../papers/topic";

type Key = keyof Fields;
/** From the top: what is read first, then the parts that open on a click, then what was read. */
const ORDER: Key[] = ["source", "by", "finding", "data", "use", "project", "about", "question", "outline", "figures", "method", "limits", "proof", "keywords", "topic", "doi", "file", "read"];
/** The parts that fold, each with the rows that open with it. */
const FOLDS: { keys: Key[] }[] = [{ keys: ["about", "question"] }, { keys: ["outline"] }, { keys: ["figures"] }, { keys: ["method"] }, { keys: ["limits"] }, { keys: ["proof"] }, { keys: ["keywords", "topic", "doi", "file"] }];

const list = (v: unknown): string[] => (Array.isArray(v) ? v : v ? [v] : []).map(x => (typeof x === "string" ? x : typeof x === "number" ? String(x) : "")).filter(x => x.trim());
const words = (v: unknown) => list(v).map(x => readLink(x)?.words ?? x);
const facts = (v: unknown) => words(v).flatMap(x => x.split(/；|; (?=\S)/)).filter(x => x.trim()).length;
const short = (s: string, n = 30) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

/** The line a folded part shows: its name, and in gray how much is in it. */
function lineOf(keys: readonly Key[], d: Record<string, unknown>, l: Lang): { title: string; hint: string } {
  const f = FIELDS[l], n = (k: Key) => list(d[f[k]]).length;
  switch (keys[0]) {
    case "about": return { title: n("about") ? f.about : f.question, hint: short(words(d[f.about])[0] ?? words(d[f.question])[0] ?? "") };
    case "outline": return { title: f.outline, hint: T(`${n("outline")} 个部分`, `${n("outline")} parts`) };
    case "figures": { const all = words(d[f.figures]), tables = all.filter(x => /^(?:表|Table)/.test(x)).length, figs = all.length - tables;
      return { title: f.figures, hint: [figs ? T(`${figs} 张图`, `${figs} figure${figs > 1 ? "s" : ""}`) : "", tables ? T(`${tables} 张表`, `${tables} table${tables > 1 ? "s" : ""}`) : ""].filter(Boolean).join(" · ") }; }
    case "method": return { title: l === "zh" ? "研究方法与条件" : "Method and conditions", hint: T(`${facts(d[f.method])} 条`, `${facts(d[f.method])}`) };
    case "limits": return { title: f.limits, hint: T(`${facts(d[f.limits])} 条`, `${facts(d[f.limits])}`) };
    case "proof": return { title: f.proof, hint: T(`每条结论对应的原句，${n("proof")} 句`, `the sentence behind each line, ${n("proof")}`) };
    default: return { title: [n("keywords") ? f.keywords : "", list(d[f.topic]).length ? T("主题", "Topic") : "", d[f.doi] ? "DOI" : "", d[f.file] ? f.file : ""].filter(Boolean).join(T("、", ", ")), hint: short([...words(d[f.keywords]), ...list(d[f.topic]).map(bare)].join(" · "), 40) };
  }
}

/** Marks the rows of one card. Called again whenever the card changed: what you opened stays open. */
export function layCard(box: HTMLElement, d: Record<string, unknown>, l: Lang) {
  // (Obsidian names a row by its key in small letters: "DOI" is "doi" there)
  const f = FIELDS[l], all = Array.from(box.querySelectorAll<HTMLElement>(".metadata-property")), row = (k: Key) => all.find(e => rowName(e.dataset.propertyKey) === f[k].toLowerCase()) ?? null;
  ORDER.forEach((k, i) => { const e = row(k); if (!e) return; e.setAttribute("data-tl-at", String(i + 1)); e.toggleAttribute("data-tl-empty", k !== "use" && k !== "source" && !list(d[f[k]]).length); });
  row("use")?.setAttribute("data-tl-mine", FIELDS[l].use);
  // (Obsidian's own name for it is "tags", in every language, and it says nowhere that a new one may be typed)
  const topic = row("topic"), cell = topic?.querySelector(".metadata-property-value");
  for (const e of [topic, cell]) e?.setAttribute("data-tl-name", T("主题", "Topic"));
  cell?.querySelector(".multi-select-input")?.setAttribute("data-tl-hint", T("输入新主题，按回车", "Type a new topic, then Enter"));
  for (const part of FOLDS) {
    const rows = part.keys.map(row).filter((e): e is HTMLElement => !!e && !e.hasAttribute("data-tl-empty")), first = rows[0], had = rows.map(e => e.querySelector<HTMLElement>(".tl-card-fold")).find(Boolean);
    for (const k of part.keys) { const e = row(k); if (e && !rows.includes(e)) { e.removeAttribute("data-tl-fold"); e.removeAttribute("data-tl-sub"); e.querySelector(".tl-card-fold")?.remove(); } }
    if (!first) continue;
    const { title, hint } = lineOf(part.keys, d, l), state = rows.find(e => e.hasAttribute("data-tl-fold"))?.getAttribute("data-tl-fold") ?? "shut", text = `${title}\u0001${hint}`;
    rows.forEach((e, i) => { e.setAttribute("data-tl-fold", state); e.toggleAttribute("data-tl-sub", i > 0); });
    let b = had?.parentElement === first ? had : null;
    if (had && !b) had.remove();
    if (b?.dataset.says === text) continue;
    b?.remove();
    b = createEl("button", { cls: "tl-card-fold", attr: { type: "button", "aria-expanded": String(state === "open"), "data-says": text } });
    b.createSpan({ cls: "tl-card-fold-name", text: title });
    if (hint) b.createSpan({ cls: "tl-card-fold-hint", text: hint });
    first.prepend(b);
    // (a press on it is no step into the cell: Obsidian would draw its frame around the row)
    b.addEventListener("mousedown", e => e.preventDefault());
    b.addEventListener("click", () => {
      const open = first.getAttribute("data-tl-fold") === "shut";
      for (const k of part.keys) { const e = row(k); if (e?.hasAttribute("data-tl-fold")) e.setAttribute("data-tl-fold", open ? "open" : "shut"); }
      b.setAttribute("aria-expanded", String(open));
    });
  }
}

/** Everything of it taken away again (the plugin is turned off, or this is no card any more). */
export function unlayCards(root: ParentNode) {
  root.querySelectorAll(".tl-card-fold, .tl-card-lost").forEach(e => e.remove());
  root.querySelectorAll("[data-tl-fold], [data-tl-at], [data-tl-empty], [data-tl-sub], [data-tl-mine], [data-tl-name], [data-tl-hint]").forEach(e => { for (const a of ["data-tl-fold", "data-tl-at", "data-tl-empty", "data-tl-sub", "data-tl-mine", "data-tl-name", "data-tl-hint"]) e.removeAttribute(a); });
}
