// The one gate every automatic AI request goes through (formula guesses at $, early guesses after "可得",
// messy-math rewrites, continuing text on a pause). It is checked twice: when the request is scheduled, and again
// right before it is sent, so turning AI off, moving into a code block or pausing the plugin while a timer is
// running stops the request. The AI key (asked by hand) has its own check in ai-service.ts. No Obsidian here.
import { MathCtx, mathContext } from "../core";
import { CoachSettings, aiMay } from "../settings/settings";

export type AutoAi = "formula" | "rewrite" | "prose";

/** Inside the properties block at the top of a note (not closed yet before the cursor). */
const inProperties = (textBefore: string) => textBefore.startsWith("---\n") && !/\n---\s*\n/.test(textBefore.slice(3));

/**
 * May TeX Lantern send this automatic AI request now? platformAi = this device can run AI at all (not phones).
 * No: plugin paused, AI not agreed to / not ready / off, the AI mode does not do this by itself, today's automatic
 * requests reached the mode's cap, or the cursor is in a quiet place (code block, its ``` line, `inline code`, the
 * properties block) — code and properties are never sent by themselves. autoToday = automatic requests sent today.
 */
export function autoAiAllowed(s: CoachSettings, kind: AutoAi, textBefore: string, platformAi: boolean, autoToday = 0, ctx?: MathCtx): boolean {
  if (!platformAi || !s.enabled) return false;
  if (!aiMay(s, kind === "prose" ? "prose" : "formula", autoToday)) return false;
  if (inProperties(textBefore)) return false;
  const zone = (ctx ?? mathContext(textBefore)).zone; // ctx: the shared scan of this keystroke (core contextAt)
  return zone === "text" || zone === "math";
}

/**
 * Words at the end of the line that ask for math or a structure in plain language ("x 的平方除以 2", "3 阶矩阵的行列式",
 * "derivative of sin x squared"). When nothing local answers them, AI is asked by itself after a longer pause.
 */
const MATH_WORDS = /(平方|立方|开方|根号|除以|乘以|分之|积分|求导|导数|偏导|微分|矩阵|向量|行列式|求和|累加|极限|方程|公式|函数|变换|分数|上标|下标|次方|次幂|对数|指数|正弦|余弦|正切|阶乘|概率|期望|方差|squared|cubed|square root|divided by|times|integral|derivative|matrix|vector|determinant|sum of|limit|equation|formula|fraction|power of|log of|probability|variance)/i;
export function wantsMath(lineBefore: string): boolean {
  const tail = lineBefore.slice(-60).trim();
  return tail.length >= 4 && MATH_WORDS.test(tail);
}

