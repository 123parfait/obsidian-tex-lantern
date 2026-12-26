// The line under a request before it is sent: what goes along with it (the note's title and headings, its tags, the
// discussion it goes on with), so nothing leaves without you seeing it first. And the word said instead where AI is
// off. Words only: what is sent is worked out in the context layer.
import type { Suggestion } from "../core";
import { About, aboutEmpty } from "../context/identity";
import { KEYS, T } from "../i18n";
import { platform } from "../platform";

/** Gray text that sends a request when taken. */
export const SENDS = ["ask", "ask-deep", "ask-go"];

/** rounds = rounds of the discussion it goes on with so far (-1 = a new discussion). */
export function sendsLine(about: About, rounds: number): string {
  const parts: string[] = [];
  if (about.title || about.headings.length) parts.push("📄 " + [about.title, ...about.headings].filter(Boolean).join(" › "));
  if (about.tags.length) parts.push("🏷 " + about.tags.slice(0, 3).map(t => "#" + t).join(" ") + (about.tags.length > 3 ? " …" : ""));
  if (about.folder) parts.push("📁 " + about.folder);
  if (about.props.length) parts.push(T(`🗂 ${about.props.length} 个属性`, `🗂 ${about.props.length} properties`));
  const go = rounds > 0 ? T(`↳ 接着上面的讨论（已有 ${rounds} 轮）`, `↳ Goes on with the discussion above (${rounds} round${rounds > 1 ? "s" : ""} so far)`)
    : rounds === 0 ? T("↳ 接着上面的讨论", "↳ Goes on with the discussion above") : "";
  const along = aboutEmpty(about) ? "" : T("会带上：", "Sends along: ") + parts.join(" · ");
  return [go, along].filter(Boolean).join(" · ");
}

/** ";;" where AI is off (settings › AI context): said instead of what Tab would send; nothing is sent. */
export function offHere(s: Suggestion): Suggestion {
  return { ...s, id: "ask-off-here", insert: "", sends: undefined, keepHint: true,
    hint: T("这里关掉了 AI（设置 › AI 上下文），本地补全照常", "AI is off here (settings › AI context); local suggestions still work") };
}

/** How pictures near a ";;;" request stand: chosen on the line (three ways), always sent, never sent, or the AI cannot see them. */
export type PicsLine = "once" | "always" | "none" | "set-always" | "set-never" | "blind";

/**
 * The picture part of the line under a ";;;" request. n = pictures that could go; tokens = about how many they
 * cost, where the service says how it counts (null = not known: "pictures use more").
 */
export function picturesLine(n: number, how: PicsLine, tokens: number | null): string {
  const cost = tokens ? T(`约 ${tokens >= 1000 ? (tokens / 1000).toFixed(1) + "k" : tokens} tokens`, `about ${tokens >= 1000 ? (tokens / 1000).toFixed(1) + "k" : tokens} tokens`)
    : T("图片用量较高", "pictures use more");
  // On a phone there is a button for it (editor/widget.ts)
  const others = platform.touch ? T("（点「换一种」换）", " (tap “Other choice”)") : T(`（按 ${KEYS.next} 换）`, ` (${KEYS.next} for other choices)`);
  switch (how) {
    case "once": return T(`🖼 附近 ${n} 张图：仅这次带图 · ${cost}`, `🖼 ${n} picture${n > 1 ? "s" : ""} nearby: send this time only · ${cost}`) + others;
    case "always": return T(`🖼 附近 ${n} 张图：发送并记住（以后都带） · ${cost}`, `🖼 ${n} picture${n > 1 ? "s" : ""} nearby: send, and from now on · ${cost}`) + others;
    case "none": return T(`🖼 附近 ${n} 张图：这次不带图`, `🖼 ${n} picture${n > 1 ? "s" : ""} nearby: not this time`) + others;
    case "set-always": return T(`🖼 带上附近 ${n} 张图 · ${cost}`, `🖼 Sends the ${n} picture${n > 1 ? "s" : ""} nearby · ${cost}`);
    case "set-never": return T(`🖼 附近 ${n} 张图不带（设置 › AI 上下文 可改）`, `🖼 ${n} picture${n > 1 ? "s" : ""} nearby not sent (settings › AI context)`);
    case "blind": return T(`🖼 这个 AI 看不了图，只告诉它附近有 ${n} 张`, `🖼 This AI cannot see pictures: it is only told there ${n > 1 ? `are ${n}` : "is one"} nearby`);
  }
}
