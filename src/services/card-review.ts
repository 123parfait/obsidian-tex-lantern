// 「复核」 on a card of 整理资料 (0.5.5, user 12-28): what AI wrote on it (核心结论, 关键数据, 文章概要, 研究问题, 研究方法,
// 局限性), line by line, against the whole document, with the same second look as an answer gets (services/review.ts).
// Only on a click. What it says is kept on this device, per line: a line you change afterwards has no verdict any more,
// the others keep theirs. 我的笔记 is yours and never among the lines. 使用修改建议 writes that one line of the card,
// because you pressed it, and can be taken back.
import { Notice, type App, type TFile } from "obsidian";
import type { Judged, Review, ReviewItem, ReviewRead } from "../core/review";
import { reviewKey } from "../core/review";
import { T } from "../i18n";
import { unmarked } from "../papers/beside";
import { FIELDS, type Lang } from "../papers/card";
import { type CardLine, cardLines, withLine } from "../papers/card-lines";
import { docName } from "../papers/cite";
import { cleanWords } from "../papers/link";
import type { Row } from "../papers/merge";
import { editCard } from "../papers/names";
import { propsOf } from "./card-face";
import { loadLocal, saveLocal } from "../platform/vault-local";
import { STATED_MAX } from "../tasks/review-items";
import type { Desk, Subject } from "./review";
const idOf = (d: Record<string, unknown>, l: Lang) => { const v = d[FIELDS[l].id]; return typeof v === "string" ? v : ""; };

/** What a look said of one line, with the line as it stood. `was` = what it said before you took the suggestion. */
type KeptItem = Judged & { row: Row; say: string; was?: string };
interface Kept { at: number; model: string; read: ReviewRead[]; skipped?: string[]; items: KeptItem[] }
const KEY = (id: string) => `tex-lantern-card-review-${id}`;

export interface CardDeskHost {
  app: App;
  /** What stands for the card's document where an answer rests on it (null = it is not there). */
  docPath(f: TFile, data: Record<string, unknown>): string | null;
}

const langOf = (d: Record<string, unknown>): Lang | undefined => (["zh", "en"] as const).find(l => FIELDS[l].source in d && FIELDS[l].id in d);
const sameLine = (i: KeptItem, x: CardLine) => i.row === x.row && i.say === x.say;

/** The cards as something a second look can be taken of: `id` = the path of the card. */
export function cardDesk(h: CardDeskHost): Desk {
  // (read from the device when a card is shown, and kept here while Obsidian is open)
  const had = new Map<string, Kept | null>();
  const keptOf = (id: string) => { if (!had.has(id)) had.set(id, loadLocal<Kept>(KEY(id))); return had.get(id) ?? null; };
  const put = (id: string, k: Kept | null) => { had.set(id, k); saveLocal(KEY(id), k); };
  return (_talk, path) => {
    const file = h.app.vault.getFileByPath(path), d = file && propsOf(h.app, file), l = d && langOf(d);
    if (!file || !d || !l) return undefined;
    const { text, lines } = cardLines(d, l), id = idOf(d, l) || path, kept = keptOf(id), doc = h.docPath(file, d);
    const items: ReviewItem[] = (kept?.items ?? []).flatMap(i => { const x = lines.find(n => sameLine(i, n)); if (!x) return []; const { row: _r, say: _s, was: _w, ...j } = i; return [{ ...j, from: x.from, to: x.to }]; });
    const review: Review | undefined = kept && items.length ? { of: reviewKey(text), at: kept.at, model: kept.model, items, read: kept.read, ...(kept.skipped?.length ? { skipped: kept.skipped } : {}) } : undefined;
    const lineAt = (from: number) => lines.find(x => x.from === from);
    /** Written on the card, then in what is kept; false = the line is not there as it was. */
    const write = async (i: KeptItem, to: string): Promise<boolean> => {
      const cell = withLine(d, l, i.row, i.say, to);
      if (!cell) { new Notice(T("这一行在卡片上已经和复核时不一样了，没有改动。", "This line of the card is not what it was when it was looked at: nothing was changed."), 8000); return false; }
      await h.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => editCard(fm, c => { c[cell.key] = cell.value; }));
      return true;
    };
    const subject: Subject = {
      answer: text,
      stated: () => ({ list: lines.slice(0, STATED_MAX).map((x, i) => ({ k: i + 1, item: i, from: x.from, to: x.to, text: unmarked(x.say) })), more: Math.max(0, lines.length - STATED_MAX) }),
      wanted: doc ? [{ path: doc, name: docName(d) }] : [],
      ...(review ? { review } : {}),
      keep: r => {
        put(id, { at: r.at, model: r.model, read: r.read, ...(r.skipped?.length ? { skipped: r.skipped } : {}), items: r.items.flatMap(i => { const x = lineAt(i.from); if (!x) return []; const { from: _f, to: _t, ...j } = i; return [{ ...j, row: x.row, say: x.say }]; }) });
        return true;
      },
      settle: async (from, did) => {
        const x = lineAt(from), i = x && kept?.items.find(n => sameLine(n, x));
        if (!kept || !i) return false;
        const { did: _d, was, ...rest } = i;
        let now: KeptItem;
        if (did === "fix") { if (!i.fix || i.did === "fix" || !await write(i, i.fix)) return false; now = { ...rest, say: cleanWords(i.fix), was: i.say, did }; }
        else if (i.did === "fix" && was !== undefined) { if (!await write(i, was)) return false; now = { ...rest, say: was, ...(did ? { did } : {}) }; }
        else now = { ...rest, ...(did ? { did } : {}) };
        put(id, { ...kept, items: kept.items.map(n => (n === i ? now : n)) });
        return true;
      },
    };
    return subject;
  };
}
