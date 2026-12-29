// Which of your requests for a table or a drawing still have to be told to AI (0.5.5, user 12-26: fifty changes must not
// send fifty requests). What was asked for once and went into the note is done: the thing itself shows it. Of two
// lasting ones about the same matter and the same part, the later one counts. Everything not clearly one of these
// stays, in your own words and in order. No AI, no summary. Pure.
import { namesOf, sameThing } from "../core/value-names";
import type { KeptRound } from "./round-format";

/** Holds from then on: how it is written, ordered, what never to do. Said together with a single change, it still holds. */
const LASTING = /保留|保持|统一|一律|都[用按写是要]|全部|所有|始终|一直|以后|今后|每[次个一]|不要|别[再把写用]|不用|格式|单位|小数|有效数字|对齐|居中|顺序|排[序列]|从.{1,6}到|风格|语气|\b(?:always|every|all|keep|never|don'?t|format|units?|decimals?|significant|align|order|sort|style)\b/i;
/** One change of its parts: a row, a column, a box, a line put in, taken out or moved. */
const ONCE = /(?:删|去掉|移除|拿掉|加|添|插入|新增|增加|补|合并|拆|对调|互换|移到|挪到|放到).{0,24}?(?:行|列|格|栏|框|步|线|箭头|节点)|(?:行|列|格|栏|框|步|线|箭头|节点).{0,12}?(?:删|去掉|移除|拿掉|移到|挪到|放到|对调|互换)|\b(?:delete|remove|add|insert|move|swap|merge|split)\b.{0,40}?\b(?:rows?|columns?|cells?|box(?:es)?|steps?|lines?|arrows?|nodes?)\b/i;
/** One order for the whole of it, whatever it goes by. */
const ORDER = /排[序列]|升序|降序|从.{1,6}到|\b(?:order|sort)\b/i;
/** Matters of which only one can hold for a part. */
const ONE_OF = [/小数|有效数字|位数|精确到|\b(?:decimals?|significant)\b/i, /单位|换算|\bunits?\b/i, ORDER, /对齐|居中|\balign/i];

const scope = (s: string) => namesOf(ONE_OF.reduce((t, r) => t.replace(new RegExp(r.source, "gi"), " "), s).replace(new RegExp(LASTING.source, "gi"), " ").replace(/[一二两三四五六七八九十\d]+\s*位/g, " "));
const oneScope = (a: string, b: string) => { const [x, y] = [scope(a), scope(b)], bare = [x, y].map(n => !n.runs.length && !n.labels.length); return bare[0] || bare[1] ? bare[0] && bare[1] : sameThing(x, y) === "same"; };

export type Standing = "holds" | "done" | "replaced";
/** For every round, in order: does its request still have to be told? */
export function standingAsks(rounds: readonly Pick<KeptRound, "request" | "taken" | "asked">[]): Standing[] {
  return rounds.map((r, i) => {
    if (LASTING.test(r.request)) {
      const of = ONE_OF.filter(x => x.test(r.request));
      return of.length === 1 && !ONCE.test(r.request) && rounds.slice(i + 1).some(x => of[0].test(x.request) && (of[0] === ORDER || oneScope(r.request, x.request))) ? "replaced" : "holds";
    }
    return r.taken && !r.asked && ONCE.test(r.request) ? "done" : "holds";
  });
}
