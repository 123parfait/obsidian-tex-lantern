// The words of the 「额度」 card: windows, times and money as people read them. Rounded so that nothing looks better than
// it is: 0.4 % is "less than 1 %", not 0 and not 1.
import type { Money, Quota, QuotaWindow, Reset } from "../ai/quota/quota";
import type { AiShare } from "../ai/usage";
import { LANG, T } from "../i18n";

/** Below this much left (percent) it turns orange. */
export const LOW = 20;
const two = (n: number) => String(n).padStart(2, "0");
export const clock = (at: number) => { const d = new Date(at); return `${two(d.getHours())}:${two(d.getMinutes())}`; };

/** "还剩 68%". Rounded down; a little left is not nothing. */
export const leftText = (left: number) => (left > 0 && left < 1 ? T("还剩不到 1%", "less than 1% left") : T(`还剩 ${Math.floor(left + 1e-6)}%`, `${Math.floor(left + 1e-6)}% left`));

/** What one window is called, from how long it is (a minute too few or too many is the program's rounding). */
export function windowName(w: QuotaWindow): string {
  const m = w.minutes, near = (unit: number) => m !== null && Math.abs(m - Math.round(m / unit) * unit) <= 1 && Math.round(m / unit) > 0 ? Math.round(m / unit) : 0;
  if (m === null) {
    const kinds: Record<string, string> = { "premium interactions": T("高级请求", "Premium requests"), chat: T("聊天", "Chat"), completions: T("补全", "Completions") };
    return w.of ? kinds[w.of] ?? w.of : T("这个周期", "This period");
  }
  const days = near(1440), hours = near(60);
  const name = days ? T(`${days} 天`, days === 1 ? "1 day" : `${days} days`) : hours ? T(`${hours} 小时`, hours === 1 ? "1 hour" : `${hours} hours`) : T(`${m} 分钟`, `${m} minutes`);
  return w.of ? T(`${name}（${w.of}）`, `${name} (${w.of})`) : name;
}

const DAYS = { zh: ["周日", "周一", "周二", "周三", "周四", "周五", "周六"], en: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** When it starts over, in this device's own time: today by the clock, this week by the day, later by the date. */
export function resetText(r: Reset | null, now = Date.now()): string {
  if (!r) return "";
  // To the nearest minute: programs say 14:29:59.9 for half past two
  const at = Math.round(r.at / 60_000) * 60_000, d = new Date(at), ahead = r.at - now, hour = 3_600_000;
  const date = T(`${d.getMonth() + 1} 月 ${d.getDate()} 日`, `${MONTHS[d.getMonth()]} ${d.getDate()}`);
  const when = r.day ? date : ahead < 24 * hour ? clock(at) : ahead < 6 * 24 * hour ? `${DAYS[LANG][d.getDay()]} ${clock(at)}` : `${date} ${clock(at)}`;
  return r.day ? T(`${when}重置`, `resets ${when}`) : T(`${when} 重置`, `resets ${when}`);
}

const SIGNS: Record<string, string> = { CNY: "¥", USD: "$" };
/** "¥ 23.60": the service's own currency; one without a sign here is written as its code. */
export const moneyText = (m: Money) => `${SIGNS[m.currency] ?? m.currency} ${m.amount}`.trim();
/** "$ 10" for a round limit. */
export const roundMoney = (m: Money) => moneyText({ ...m, amount: m.amount.replace(/\.0+$/, "") });

/** The window that would stop you first. */
export const tightest = (w: readonly QuotaWindow[]) => w.reduce((a, b) => (b.left < a.left ? b : a));

/** One short piece for a row, the menu and the light: what is left, and if that is little. "" = nothing short to say. */
export function shortText(q: Quota, now = Date.now()): { text: string; low: boolean; part: number | null } {
  if (q.kind === "windows") {
    const w = q.windows.filter(x => !x.resets || x.resets.at > now);
    if (!w.length) return { text: "", low: false, part: null };
    const left = tightest(w).left;
    return { text: leftText(left), low: left < LOW, part: left };
  }
  if (q.kind === "balance") return { text: q.money.map(moneyText).join(" · "), low: q.money.every(m => Number(m.amount) <= 0), part: null };
  if (q.kind === "key") return q.left ? { text: moneyText(q.left), low: q.part !== null && q.part < LOW, part: q.part } : { text: T("没设上限", "no limit set"), low: false, part: null };
  return { text: q.kind === "local" ? T("本地模型", "local model") : T("不限量", "unlimited"), low: false, part: null };
}

/** All of it in one line: "5 小时还剩 87% · 7 天还剩 61%" ("" = nothing to say). */
export function leftLine(q: Quota, now = Date.now()): string {
  if (q.kind !== "windows") return q.kind === "local" ? "" : shortText(q, now).text;
  return q.windows.filter(w => !w.resets || w.resets.at > now).map(w => T(`${windowName(w)}${leftText(w.left)}`, `${windowName(w)}: ${leftText(w.left)}`)).join(" · ");
}

/** How often a key's limit starts over, as the service names it. */
export const everyText = (every: string) => ({ daily: T("，每天重置", ", resets daily"), weekly: T("，每周重置", ", resets weekly"), monthly: T("，每月重置", ", resets monthly") })[every] ?? "";

/** Why it was not found out this time. */
export function whyText(code: string, title: string): string {
  switch (code) {
    case "NOT_SIGNED_IN": return T(`还没登录 ${title}`, `${title} is not signed in`);
    case "NO_PLAN": return T("它没给出额度：可能还没登录，或者用的不是订阅", "It gave no numbers: maybe not signed in, or not a plan with limits");
    case "NOT_INSTALLED": return T(`这台电脑上没找到 ${title}`, `${title} was not found on this computer`);
    case "BAD_KEY": return T("API key 没填，或者不对了", "The API key is missing or wrong");
    case "NO_NETWORK": return T("没连上：可能是没联网", "Could not connect: maybe no network");
    case "TOO_FAST": return T("它说问得太勤了，过几分钟再查", "It was asked too often: try again in a few minutes");
    case "timeout": return T("等了太久没有回答", "No answer in time");
    case "ODD": return T("它回答的数看不懂，就不显示了", "Its numbers could not be read, so none are shown");
    default: return T("可能是没联网，或者还没登录", "Maybe no network, or not signed in");
  }
}

const n = (x: number) => x.toLocaleString("en-US");
/** "31,400 token"; with an estimate in it: "约 5,200 token". */
export const tokenText = (s: AiShare) => (s.rough ? T("约 ", "about ") : "") + T(`${n(s.tokens + s.rough)} token`, `${n(s.tokens + s.rough)} tokens`);
export const timesText = (k: number) => T(`${n(k)} 次`, k === 1 ? "1 time" : `${n(k)} times`);
