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
    default: return T("TeX Lantern AI 出错：", "TeX Lantern AI error: ") + code.slice(0, 150);
  }
}
