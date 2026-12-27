// The units a request names ("将g改成mg", "用毫克表示", "in km"): what you asked for is never held against the answer
// (user 12-27: he may mean the sign, not a conversion). Pure.
import { UNIT, unitOf } from "./units";

const ANY = new RegExp(UNIT, "gu");
/** A Chinese unit word can be part of another word ("分析"): it counts right behind 成 / 用 / 为 … and before no other word. */
const BEHIND = /(?:成|用|为|以|按|到|单位是?)\s*$/, BEFORE = /^(?:$|[^\p{L}]|为单位|来?表示|来?写|[吧呢啊的])/u;

export function unitsNamed(asked: string): Set<string> {
  const out = new Set<string>();
  for (const m of asked.matchAll(ANY)) {
    const before = asked.slice(0, m.index), after = asked.slice(m.index + m[0].length);
    if (/^[A-Za-zµμ%°]/.test(m[0]) ? !/[A-Za-z]$/.test(before) : BEHIND.test(before) && BEFORE.test(after)) out.add(unitOf(m[0]));
  }
  return out;
}
