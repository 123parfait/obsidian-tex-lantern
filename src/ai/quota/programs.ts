// How Claude Code, Codex and GitHub Copilot say what is left, each over its own control channel (the one their own
// apps use). All three mark this as something that may change: an answer in another shape is "not found out this time",
// never a guess. Tried signed out with Claude Code 2.1, Codex 0.180 and Copilot 1.0; what an account answers is from their
// published types.
import { platform } from "../../platform";
import { locate } from "../cli/setup";
import { NOT_SIGNED_IN } from "../cli/process";
import { type Talk, askProgram } from "./ask-program";
import { type Quota, type QuotaAsk, type QuotaWindow, type Table, live, percent, reset, table, trouble, words } from "./quota";

/** One window: `used` or `left` in percent. null = the program lists it without a number. */
function oneWindow(v: unknown, minutes: number | null, of: string, used: string, at: string): QuotaWindow[] {
  const w = table(v);
  if (!w || w[used] === null || w[used] === undefined) return [];
  return [{ minutes, of, left: 100 - percent(w[used]), resets: reset(w[at]) }];
}

const HOUR = 60, WEEK = 7 * 24 * HOUR;
/** Claude Code's answer to "get_usage". */
export function readClaude(answer: unknown, old = false, now = Date.now()): Quota {
  const r = table(table(answer)?.rate_limits);
  if (!r) throw trouble("NO_PLAN");
  const one = (v: unknown, minutes: number, of = "") => oneWindow(v, minutes, of, "utilization", "resets_at");
  const models = Array.isArray(r.model_scoped) ? r.model_scoped.flatMap(m => one(m, WEEK, words(table(m)?.display_name))) : [];
  const windows = [...one(r.five_hour, 5 * HOUR), ...one(r.seven_day, WEEK), ...(models.length ? models : [...one(r.seven_day_opus, WEEK, "Opus"), ...one(r.seven_day_sonnet, WEEK, "Sonnet")])];
  return { kind: "windows", windows: live(windows, now), ...(old ? { old } : {}) };
}

const CLAUDE_ARGS = ["-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose", "--tools", "", "--strict-mcp-config", "--disable-slash-commands", "--no-session-persistence"];
const claudeTalk: Talk = {
  first: [{ type: "control_request", request_id: "tex-lantern-quota", request: { subtype: "get_usage", skip_behaviors: true } }],
  hear(m) {
    const r = table(m.response);
    if (m.type !== "control_response" || r?.request_id !== "tex-lantern-quota") return undefined;
    if (r.subtype !== "success") throw trouble("NO_PLAN"); // an older version does not know the question
    return r.response;
  },
};
export async function claudeQuota(o: QuotaAsk): Promise<Quota> {
  const exe = await locate("claude", o.command);
  if (!exe) throw trouble("NOT_INSTALLED");
  // None of your own hooks and servers start with it; a version that does not know the flag starts without it
  const ask = (args: string[]) => askProgram(exe, args, claudeTalk, o.timeoutMs);
  const got = await ask([...CLAUDE_ARGS, "--safe-mode"]).catch((e: Error) => { if (/unknown option/i.test(e.message)) return ask(CLAUDE_ARGS); throw e; });
  // Told not to go online for such things, it hands out what it last knew without saying so
  return readClaude(got, !!platform.childEnv().CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC);
}

/** Codex's answer to "account/rateLimits/read". */
export function readCodex(answer: unknown, now = Date.now()): Quota {
  const r = table(table(answer)?.rateLimits);
  if (!r) throw trouble("ODD");
  const one = (v: unknown) => {
    const m = table(v)?.windowDurationMins;
    return oneWindow(v, typeof m === "number" && m > 0 ? m : null, "", "usedPercent", "resetsAt");
  };
  return { kind: "windows", windows: live([...one(r.primary), ...one(r.secondary)], now) };
}
const codexTalk = (): Talk => ({
  first: [{ jsonrpc: "2.0", id: 1, method: "initialize", params: { clientInfo: { name: "tex-lantern", title: "TeX Lantern", version: "0.5" } } }],
  hear(m, say) {
    const e = table(m.error);
    if (e && (m.id === 1 || m.id === 2)) throw refused(e);
    if (m.id === 1) { say({ jsonrpc: "2.0", method: "initialized" }); say({ jsonrpc: "2.0", id: 2, method: "account/rateLimits/read" }); }
    return m.id === 2 ? m.result ?? null : undefined;
  },
});
const refused = (e: Table) => {
  const said = words(e.message);
  return /auth|sign|log ?in/i.test(said) ? new Error(NOT_SIGNED_IN) : new Error(said || "refused");
};
export async function codexQuota(o: QuotaAsk): Promise<Quota> {
  const exe = await locate("codex", o.command);
  if (!exe) throw trouble("NOT_INSTALLED");
  return readCodex(await askProgram(exe, ["app-server"], codexTalk(), o.timeoutMs));
}

/** Copilot's answer to "account.getQuota": a share for each kind of request; the ones without a limit are not shown. */
export function readCopilot(answer: unknown, now = Date.now()): Quota {
  const q = table(table(answer)?.quotaSnapshots);
  if (!q) throw trouble("ODD");
  const all = Object.entries(q).flatMap(([name, v]) => { const s = table(v); return s ? [{ name, s }] : []; });
  const some = all.filter(x => x.s.isUnlimitedEntitlement !== true);
  if (!some.length) { if (all.length) return { kind: "unlimited" }; throw trouble("NO_PLAN"); }
  const windows = some.map(({ name, s }) => ({ minutes: null, of: some.length > 1 ? name.replace(/_/g, " ") : "", left: percent(s.remainingPercentage), resets: reset(s.resetDate) }));
  return { kind: "windows", windows: live(windows, now) };
}
const copilotTalk: Talk = {
  frames: true,
  first: [{ jsonrpc: "2.0", id: 1, method: "account.getQuota", params: {} }],
  hear(m) {
    const e = table(m.error);
    if (e && m.id === 1) throw refused(e);
    return m.id === 1 && "result" in m ? m.result ?? null : undefined;
  },
};
export const copilotQuota = async (exe: string, timeoutMs: number): Promise<Quota> =>
  readCopilot(await askProgram(exe, ["--headless", "--stdio", "--no-auto-update"], copilotTalk, timeoutMs));
