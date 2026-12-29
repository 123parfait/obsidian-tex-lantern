// What a failed AI request tells the user, in plain words. The providers throw short codes; this turns them into a notice.
import { T } from "./index";

/** Codes that mean "fix it in the settings" (shown even for requests TeX Lantern sent by itself). */
export const NEEDS_FIX = ["NOT_SIGNED_IN", "BAD_KEY", "NO_ADDRESS"];

export function aiErrorText(code: string): string {
  switch (code) {
    case "NOT_SIGNED_IN": return T("TeX Lantern：Claude Code / Codex 还没登录，去设置里点「登录」", "TeX Lantern: Claude Code / Codex is not signed in — click Sign in in the settings");
    case "BAD_KEY": return T("TeX Lantern：API key 不对或已过期，去设置 → AI 补全里换一个", "TeX Lantern: the API key is wrong or expired — change it under Settings → AI completion");
    case "NO_ADDRESS": return T("TeX Lantern：还没填 AI 服务的地址，去设置 → AI 补全里选一个服务", "TeX Lantern: no AI service address yet — pick a service under Settings → AI completion");
    case "NO_CREDIT": return T("TeX Lantern：这个 AI 服务的余额不够了，充值后再用", "TeX Lantern: your balance with this AI service has run out");
    case "TOO_FAST": return T("TeX Lantern：请求太快，服务让等一下，过几秒再试", "TeX Lantern: too many requests for the service right now — try again in a few seconds");
    case "NOT_FOUND": return T("TeX Lantern：服务说找不到，地址可能写错了（常见的是少了 /v1）", "TeX Lantern: the service found nothing there — the address may be wrong (often a missing /v1)");
    case "NO_MODEL": return T("TeX Lantern：这家服务说没有这个模型，或你的 key 用不了它。去设置 → AI 补全里换一个模型", "TeX Lantern: the service says this model does not exist, or your key may not use it — pick another model under Settings → AI completion");
    case "BAD_ADDRESS": return T("TeX Lantern：这个地址回的不是 AI 服务的内容，地址可能写错了（常见的是少了 /v1）", "TeX Lantern: that address did not answer like an AI service — it may be wrong (often a missing /v1)");
    case "NO_NETWORK": return T("TeX Lantern：连不上 AI 服务，看看网络，或地址是不是写错了", "TeX Lantern: could not reach the AI service — check the network, or the address");
    case "SERVER_BUSY": return T("TeX Lantern：AI 服务那边现在太忙或出了问题，过一会儿再试", "TeX Lantern: the AI service is busy or having trouble right now — try again in a moment");
    case "FILTERED": return T("TeX Lantern：这家服务的内容审核把这次请求拦下了，换个说法再试", "TeX Lantern: the service's content check stopped this request — try other words");
    case "TOO_LONG": return T("TeX Lantern：回答太长，没写完。把要求写小一点，或分几次要", "TeX Lantern: the answer got too long to finish — ask for less, or in parts");
    case "UNREADABLE": return T("TeX Lantern：AI 这次的回答读不出来，笔记没有改，再试一次", "TeX Lantern: this answer of AI could not be read, your note stays as it was — try again");
    case "DRAWING": return T("TeX Lantern：AI 写的图画不出来，没有放进来", "TeX Lantern: the drawing AI wrote cannot be drawn, so it is not offered");
    case "EMPTY": return T("TeX Lantern：AI 这次什么都没写出来，再试一次", "TeX Lantern: AI wrote nothing this time — try again");
    case "MODEL_UNAVAILABLE": return T("TeX Lantern：AI 程序说你的账号用不了它的模型，多半是程序太旧了。点右下角的 ⚠ AI 更新它，或在设置 → 高级 → 模型里换一个", "TeX Lantern: the AI program says your account cannot use its model — it is most likely out of date. Click ⚠ AI at the bottom right to update it, or pick another model under Settings → Advanced → Model");
    case "CODEX_TOO_OLD": return T("TeX Lantern：这个 Codex 版本太旧，关不掉它运行命令和联网的能力，为了你的笔记不被读取，没有发出去。点右下角 ⚠ AI 更新 Codex", "TeX Lantern: this Codex is too old to start without running commands or searching the web, so to keep your notes unread nothing was sent. Click ⚠ AI at the bottom right to update Codex");
    case "unsafe-argument": return T("TeX Lantern：AI 程序的路径或设置里有 % ! 这类字符，Windows 的命令行会把它们当成命令，为了安全没有启动。换一个不含这些字符的路径或模型名", "TeX Lantern: the AI program's path or a setting holds a character such as % or !, which the Windows command line would act on, so it was not started. Use a path or model name without them");
    case "AI_OFF": return T("TeX Lantern：这里已经关了 AI，这条没有发出去（设置 → AI 上下文）", "TeX Lantern: AI is off here, so this was not sent (Settings → AI context)");
    case "NO_NOTE": return T("TeX Lantern：没发出去，找不到它属于哪篇笔记", "TeX Lantern: not sent, it is not clear which note it belongs to");
    case "timeout": return T("TeX Lantern：AI 40 秒都没写完，先停下了。可以在设置 → AI 补全里点「检测」看它回答一句要多久", "TeX Lantern: AI did not finish within 40 seconds, so it was stopped. Click Check under Settings → AI completion to see how long one answer takes");
    default: return T("TeX Lantern AI 出错：", "TeX Lantern AI error: ") + code.slice(0, 150);
  }
}

/** Why it was not asked, in a word or two (said muted in a discussion box; the whole reason is aiHintText). */
export function aiShortText(code: string): string {
  switch (code) {
    case "timeout": return T("超时", "timed out");
    case "NO_NETWORK": case "BAD_ADDRESS": case "SERVER_BUSY": case "NOT_FOUND": case "NO_ADDRESS": return T("连接失败", "connection failed");
    case "AI_OFF": return T("这里已关闭 AI", "AI is off here");
    case "CODEX_TOO_OLD": return T("Codex 太旧，没发", "Codex too old: not sent");
    case "unsafe-argument": return T("路径有特殊字符，没启动", "odd character in path: not started");
    case "NO_NOTE": return T("不知道属于哪篇笔记", "note not known");
    case "NOT_SIGNED_IN": return T("AI 未登录", "AI not signed in");
    case "BAD_KEY": return T("密钥没通过", "key not accepted");
    case "NO_CREDIT": return T("余额不足", "no credit left");
    case "TOO_FAST": return T("问得太频繁", "too many requests");
    case "FILTERED": return T("被 AI 拦下了", "refused by AI");
    case "empty": case "EMPTY": return T("没有回答", "no answer");
    case "DRAWING": return T("图画不出来", "cannot be drawn");
    case "TOO_LONG": return T("内容太长", "too long");
    case "UNREADABLE": return T("回答读不出来", "answer not readable");
    case "busy": return T("AI 正忙", "AI is busy");
    default: return T("没问成", "failed");
  }
}

/** The same, short, shown at the cursor in place of "AI is writing…" (it goes when you type on). */
export function aiHintText(code: string): string {
  switch (code) {
    case "timeout": return T("⚠ AI 40 秒没写完，先停了（设置 → AI 补全 → 检测，看看它多慢）", "⚠ AI did not finish in 40 s (Settings → AI completion → Check shows how slow it is)");
    case "MODEL_UNAVAILABLE": return T("⚠ AI 程序太旧，用不了它的模型：点右下角 ⚠ AI 更新", "⚠ The AI program is out of date and cannot use its model: click ⚠ AI at the bottom right to update");
    case "NOT_SIGNED_IN": return T("⚠ AI 还没登录：点右下角 ⚠ AI 登录", "⚠ AI is not signed in: click ⚠ AI at the bottom right");
    case "AI_OFF": return T("⚠ 这里已经关了 AI，没有发出去", "⚠ AI is off here: not sent");
    case "NO_NOTE": return T("⚠ 没发出去：找不到它属于哪篇笔记", "⚠ Not sent: it is not clear which note it belongs to");
    case "busy": return T("⚠ AI 还在回答上一个", "⚠ AI is still answering the last one");
    case "BAD_KEY": case "NO_ADDRESS": case "NO_CREDIT": case "TOO_FAST": case "NOT_FOUND":
    case "NO_MODEL": case "BAD_ADDRESS": case "NO_NETWORK": case "SERVER_BUSY": case "FILTERED": case "EMPTY": case "TOO_LONG": case "UNREADABLE": case "DRAWING":
      return "⚠ " + aiErrorText(code).replace(/^TeX Lantern[^：:]*[：:]\s*/, "");
    default: return T("⚠ AI 出错了：", "⚠ AI error: ") + code.replace(/\s+/g, " ").slice(0, 80);
  }
}
