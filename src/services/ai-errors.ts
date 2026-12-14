// What a failed AI request tells the user, in plain words. The providers throw short codes; this turns them into a notice.
import { T } from "../i18n";

/** Codes that mean "fix it in the settings" (shown even for requests TeX Lantern sent by itself). */
export const NEEDS_FIX = ["NOT_SIGNED_IN", "BAD_KEY", "NO_ADDRESS"];

export function aiErrorText(code: string): string {
  switch (code) {
    case "NOT_SIGNED_IN": return T("TeX Lantern：Claude Code / Codex 还没登录，去设置里点「登录」", "TeX Lantern: Claude Code / Codex is not signed in — click Sign in in the settings");
    case "BAD_KEY": return T("TeX Lantern：API key 不对或已过期，去设置 → AI 补全里换一个", "TeX Lantern: the API key is wrong or expired — change it under Settings → AI completion");
    case "NO_ADDRESS": return T("TeX Lantern：还没填 AI 服务的地址，去设置 → AI 补全里选一个服务", "TeX Lantern: no AI service address yet — pick a service under Settings → AI completion");
    case "NO_CREDIT": return T("TeX Lantern：这个 AI 服务的余额不够了，充值后再用", "TeX Lantern: your balance with this AI service has run out");
    case "TOO_FAST": return T("TeX Lantern：请求太快，服务让等一下，过几秒再试", "TeX Lantern: too many requests for the service right now — try again in a few seconds");
    case "NOT_FOUND": return T("TeX Lantern：服务说找不到，地址或模型名可能写错了", "TeX Lantern: the service found nothing there — the address or model name may be wrong");
    case "MODEL_UNAVAILABLE": return T("TeX Lantern：AI 程序说你的账号用不了它的模型，多半是程序太旧了。点右下角的 ⚠ AI 更新它，或在设置 → AI 补全里换一个模型", "TeX Lantern: the AI program says your account cannot use its model — it is most likely out of date. Click ⚠ AI at the bottom right to update it, or pick another model under Settings → AI completion");
    case "timeout": return T("TeX Lantern：AI 40 秒都没写完，先停下了。可以在设置 → AI 补全里点「检测」看它回答一句要多久", "TeX Lantern: AI did not finish within 40 seconds, so it was stopped. Click Check under Settings → AI completion to see how long one answer takes");
    default: return T("TeX Lantern AI 出错：", "TeX Lantern AI error: ") + code.slice(0, 150);
  }
}

/** The same, short, shown at the cursor in place of "AI is writing…" (it goes when you type on). */
export function aiHintText(code: string): string {
  switch (code) {
    case "timeout": return T("⚠ AI 40 秒没写完，先停了（设置 → AI 补全 → 检测，看看它多慢）", "⚠ AI did not finish in 40 s (Settings → AI completion → Check shows how slow it is)");
    case "MODEL_UNAVAILABLE": return T("⚠ AI 程序太旧，用不了它的模型：点右下角 ⚠ AI 更新", "⚠ The AI program is out of date and cannot use its model: click ⚠ AI at the bottom right to update");
    case "NOT_SIGNED_IN": return T("⚠ AI 还没登录：点右下角 ⚠ AI 登录", "⚠ AI is not signed in: click ⚠ AI at the bottom right");
    case "busy": return T("⚠ AI 还在回答上一个", "⚠ AI is still answering the last one");
    case "BAD_KEY": case "NO_ADDRESS": case "NO_CREDIT": case "TOO_FAST": case "NOT_FOUND":
      return "⚠ " + aiErrorText(code).replace(/^TeX Lantern[^：:]*[：:]\s*/, "");
    default: return T("⚠ AI 出错了：", "⚠ AI error: ") + code.replace(/\s+/g, " ").slice(0, 80);
  }
}
