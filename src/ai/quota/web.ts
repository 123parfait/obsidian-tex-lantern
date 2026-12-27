// The web services that say what is left to the same key that asks questions: one GET each, at the service's own address
// (told apart by the exact host, so a key never goes anywhere else). The others only show it on their own pages.
//   DeepSeek   api-docs.deepseek.com: the balance, in one or two currencies, each named
//   Kimi       platform.kimi.com (yuan) and platform.kimi.ai (dollars): the answer names no currency, the pages do
//   OpenRouter openrouter.ai/docs: the limit of this key in dollars; the account's balance needs another kind of key
import { type Quota, type Table, amount, percent, table, trouble } from "./quota";

interface Way { url: string; read(j: Table): Quota }

function kimi(host: string, currency: string): Way {
  return { url: `https://${host}/v1/users/me/balance`, read: j => {
    if (j.code !== 0) throw trouble("ODD");
    return { kind: "balance", money: [amount(table(j.data)?.available_balance, currency)] };
  } };
}

const WAYS: Record<string, Way> = {
  "api.deepseek.com": { url: "https://api.deepseek.com/user/balance", read: j => {
    const list = Array.isArray(j.balance_infos) ? j.balance_infos : [];
    if (!list.length) throw trouble("ODD");
    return { kind: "balance", money: list.map(b => { const t = table(b); return amount(t?.total_balance, typeof t?.currency === "string" ? t.currency : ""); }) };
  } },
  "api.moonshot.cn": kimi("api.moonshot.cn", "CNY"),
  "api.moonshot.ai": kimi("api.moonshot.ai", "USD"),
  "openrouter.ai": { url: "https://openrouter.ai/api/v1/key", read: j => {
    const d = table(j.data);
    if (!d || !("limit" in d) || !("limit_remaining" in d)) throw trouble("ODD");
    if (d.limit === null || d.limit_remaining === null) return { kind: "key", left: null, limit: null, part: null, every: "" };
    const left = amount(d.limit_remaining, "USD"), limit = amount(d.limit, "USD"), of = Number(limit.amount), has = Number(left.amount);
    return { kind: "key", left, limit, part: of > 0 ? percent(Number((Math.max(0, has) / of * 100).toFixed(6))) : 0, every: typeof d.limit_reset === "string" ? d.limit_reset : "" };
  } },
};

/** How this service is asked (null = it has no way that is open to an ordinary key). */
export function webWay(base: string): Way | null {
  try { const u = new URL(base); return u.protocol === "https:" ? WAYS[u.hostname] ?? null : null; } catch { return null; }
}
