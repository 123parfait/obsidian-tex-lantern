// The short words for how far a discussion is: on its box, its line, the sheet of a phone and the panel.
import { roundCount } from "../discuss/round-count";
import { T } from "../i18n";
import type { TalkView } from "../services/task-talks";

const secs = (from: number, now = Date.now()) => `${Math.max(0, Math.round((now - from) / 1000))}s`;

/** The short word for how far a discussion is ("" = nothing going on). */
export function talkStatus(v: TalkView, now = Date.now()): string {
  const l = v.live;
  if (!l) return !v.unread ? "" : v.asks ? T("AI 在问你", "AI asks you") : T("✓ 好了", "✓ ready");
  if (l.state === "queued") return T("排队中", "waiting");
  // Thinking for a while with nothing written yet (Codex thinks it all through first): said so, it is not stuck
  // After a minute with nothing yet: what it waits for, and how long (user 12-19)
  if (l.state === "running" && !l.partial && l.mode === "deep" && now - l.startedAt > 60_000) return T("等第一段回答 · 已等 ", "waiting for the first part · ") + secs(l.startedAt, now);
  if (l.state === "running") return (l.partial ? T("正在写", "writing") : l.mode === "deep" ? T("正在想", "thinking") : T("正在写", "writing")) + " · " + secs(l.startedAt, now);
  if (l.state === "failed") return T("没写成", "failed");
  return l.asked ? T("AI 在问你", "AI asks you") : T("✓ 好了", "✓ ready");
}
export const statusClass = (v: TalkView) => (v.live ? (v.live.state === "ready" && v.live.asked ? "asked" : v.live.state) : v.asks ? "asked" : "ready");

/** 「3 轮」 ("" = not worth a word yet). */
export function roundsWord(v: Pick<TalkView, "rounds">): string { const n = roundCount(v.rounds); return n > 1 ? T(`${n} 轮`, `${n} rounds`) : ""; }
