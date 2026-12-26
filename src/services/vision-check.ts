// The button "Check: can it see pictures" (settings › AI context): one tiny picture of a single colour is sent to the
// AI in use and it is asked which colour it is. The answer is remembered per AI and model, so pictures are only sent
// to one that can see them. It uses a tiny bit of your quota, and only when you press it. No Obsidian here.
import type { AskHow } from "../ai/client";
import { AskImage, NO_IMAGES } from "../ai/provider";
import { T } from "../i18n";
import type { CoachSettings } from "../settings/settings";
import { aiHintText } from "../i18n/ai-errors";

/** A 32 × 32 picture that is red all over (made for this check; nothing of yours). */
export const TEST_PICTURE: AskImage = { name: "check.png", mime: "image/png",
  data: "iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAIAAAD8GO2jAAAAKklEQVR42mN4oKBAU8QwasGoBaMWjFowasGoBaMWjFowasGoBaMWDBULAKWUgD269a5MAAAAAElFTkSuQmCC" };

const ASK = "One picture is attached. Which single colour fills it? Reply with one word only: red, green, blue or yellow. If no picture reached you, reply with the one word: none.";

export interface VisionCheckDeps {
  settings: CoachSettings;
  ask(prompt: string, how: AskHow): Promise<string>;
  /** Which AI and model the answer is kept for (services/image-load.ts visionKey). */
  key(): string;
  save(): void;
}

/** Runs the check and says the result in one line. true = it sees pictures, false = it does not, null = the request itself failed. */
export async function visionCheck(d: VisionCheckDeps, say: (line: string) => void): Promise<boolean | null> {
  const s = d.settings, key = d.key();
  const keep = (sees: boolean) => { s.aiVision[key] = sees; d.save(); return sees; };
  try {
    const reply = await d.ask(ASK, { kind: "test", timeoutMs: 90000, effort: "low", model: s.aiModelDeep ?? undefined, maxTokens: 200, images: [TEST_PICTURE] });
    if (/\bred\b/i.test(reply)) { say(T("✓ 这个 AI 能看图", "✓ This AI can see pictures")); return keep(true); }
    say(T("✗ 这个 AI 看不了图：以后只会告诉它附近有几张图，不会把图发过去", "✗ This AI cannot see pictures: it will only be told how many are nearby, they are not sent"));
    return keep(false);
  } catch (e) {
    const code = e instanceof Error ? e.message : String(e);
    if (code === NO_IMAGES) { say(T("✗ 这个 AI 不接收图片：以后只会告诉它附近有几张图", "✗ This AI does not take pictures: it will only be told how many are nearby")); return keep(false); }
    // The request itself failed (no network, wrong key…): nothing is learned about pictures
    say("✗ " + T("没检测成：", "The check did not work: ") + aiHintText(code).replace(/^⚠\s*/, ""));
    return null;
  }
}
