// 「额度」 (user 12-27, three pictures agreed to): the AI in use on top, the others one row each, opened with 「换成它」, and what
// TeX Lantern used today. By keys alone: ↑ ↓ walk, Enter does it, Esc closes and the keys are back in the note.
// variants: zh en dark phone
import { start } from "../kit.mjs";
const { page, L, sleep, eq, EN, PHONE, shot, finish } = await start("plugin", phone => (phone ? { width: 390, height: 760, isMobile: true, hasTouch: true } : { width: 1000, height: 760 }));
const NOW = Date.UTC(2026, 11, 27, 22, 17), H = 3600e3, win = (minutes, left, at, of = "", day = false) => ({ minutes, of, left, resets: { at, day } });
const press = async (...ks) => { for (const k of ks) { await page.keyboard.press(k); await sleep(60); } };
const text = sel => page.evaluate(s => [...document.querySelectorAll(s)].map(e => e.innerText.replace(/\s*\n\s*/g, " ").trim()), sel);
// (opened from the light's menu it begins with 「返回」; by a command, as on the phone, it has none)
const card = async () => { const t = (await text(".tl-quota"))[0]; if (t !== undefined && /^(返回|Back) /.test(t) === !!PHONE) return "no or a wrong way back: " + t; return t?.replace(/^(返回|Back) /, "") ?? null; };
const height = () => page.evaluate(() => Math.round(document.querySelector(".tl-quota").getBoundingClientRect().height));
const open = async () => { if (PHONE) await L("cmd", "quota"); else { await page.click(".tl-light"); await sleep(150); await press("ArrowDown", "ArrowDown", "ArrowDown", "Enter"); } await sleep(120); };
const W = { claude: { kind: "windows", windows: [win(300, 68, NOW + 83 * 60e3), win(10080, 82, NOW + 58.72 * H)] }, codex: { kind: "windows", windows: [win(300, 12, NOW + 38 * 60e3), win(10080, 64, NOW + 112.2 * H)] } };
const DS = "https://api.deepseek.com", OR = "https://openrouter.ai/api/v1", OA = "https://api.openai.com/v1", yuan = { kind: "balance", money: [{ amount: "23.60", currency: "CNY" }] };
const ai = (aiBackend, more = {}) => ({ aiBackend, ...more }), web = aiBaseUrl => ai("openai", { aiBaseUrl, aiModel: "m" });
const use = (requests, tokens, rough = 0) => ({ requests, tokens, rough });
await L("set", "# 咖啡记录\n\n水温 92 ℃。\n"); await sleep(100);
await page.evaluate(() => { const v = window.lab.view(); window.lab.workspace().activeEditor = { editor: { cm: v, focus: () => v.focus() }, getMode: () => "source" }; });

if (!PHONE) {
  await L("quota", [ai("claude", { aiModel: "haiku" }), ai("codex", { aiModelDeep: "gpt-6" }), web(DS)], { ...W, ["openai|" + DS]: yuan }, { claude: use(12, 31400), codex: use(3, 6800) }, NOW);
  await page.click(".tl-light"); await sleep(150);
  eq("not asked yet: the menu says no number, and asks nothing", [(await text(".menu-item"))[3], await L("quotaIn")], [EN ? "Quota" : "额度", []]);
  await press("Escape"); await sleep(80);
  await open();
  const waiting = await height();
  eq("open: asked all at once; says so", [await card().then(c => /正在查…|Asking…/.test(c)), (await L("quotaIn")).sort()], [true, ["claude", "codex", "openai " + DS]]);
  await sleep(120);
  eq("the card does not jump when the numbers come", Math.abs(await height() - waiting) <= 6, true);
  eq("the AI in use, the others one row each, today", await card(), EN
    ? "Claude Code In use at 22:17 5 hours 68% left resets 23:40 7 days 82% left resets Wed 09:00 Codex 12% left DeepSeek ¥ 23.60 Used by TeX Lantern today Claude Code 12 times 31,400 tokens Codex 3 times 6,800 tokens"
    : "Claude Code 正在用 22:17 查的 5 小时 还剩 68% 23:40 重置 7 天 还剩 82% 周三 09:00 重置 Codex 还剩 12% DeepSeek ¥ 23.60 TeX Lantern 今天用的 Claude Code 12 次 31,400 token Codex 3 次 6,800 token");
  eq("nothing sticks out of the card or the window", await page.evaluate(() => { const c = document.querySelector(".tl-quota"), r = c.getBoundingClientRect(); return [c.scrollWidth <= c.clientWidth, r.top >= 0, r.right <= innerWidth, r.bottom <= innerHeight, [...c.querySelectorAll("*")].every(e => e.getBoundingClientRect().right <= r.right + 1)]; }), [true, true, true, true, true]);
  await shot("1-card");
  await press("ArrowDown", "ArrowDown", "Enter"); await sleep(80);
  eq("↓ ↓ Enter: Codex is open, with 换成它", (await text(".tl-quota-inner"))[0], EN ? "5 hours 12% left resets 22:55 7 days 64% left resets Fri 14:29 Switch to it" : "5 小时 还剩 12% 22:55 重置 7 天 还剩 64% 周五 14:29 重置 换成它");
  await shot("2-other-open");
  await press("Enter"); await sleep(60); eq("Enter again: closed", (await text(".tl-quota-inner")).length, 0);
  await press("Enter", "ArrowDown", "Enter"); await sleep(150);
  eq("换成它: Codex is on top, with its own models; Claude Code is a row", [await L("inUse"), (await text(".tl-quota-name"))[0], (await text(".tl-quota-row"))[0]], [{ id: "codex", model: "", deep: "gpt-6", base: "" }, "Codex", EN ? "Claude Code 68% left" : "Claude Code 还剩 68%"]);
  eq("nothing was asked again for it, nothing typed into the note", [(await L("quotaIn")).length, await L("doc")], [3, "# 咖啡记录\n\n水温 92 ℃。\n"]);
  await press("ArrowDown"); await press("Enter"); await sleep(60);
  eq("⟳ too soon: said, not asked", [/刚查过|Just asked/.test(await card()), (await L("quotaIn")).length], [true, 3]);
  await press("Escape"); await sleep(80);
  eq("Esc: closed, the keys are in the note", [await card(), (await L("focusIn")).includes("cm-content")], [null, true]);
  await page.click(".tl-light"); await sleep(150);
  eq("the menu says what is known now", (await text(".menu-item"))[3], EN ? "Quota 12% left" : "额度 还剩 12%");
  await shot("3-menu"); await press("Escape");
  await page.hover(".tl-light"); eq("…and so does pointing at the light", await page.evaluate(() => document.querySelector(".tl-light").getAttribute("aria-label")), EN ? "TeX Lantern, 12% left" : "TeX Lantern，还剩 12%");
  await open(); await page.mouse.click(300, 200); await sleep(80); eq("a click elsewhere closes it", await card(), null);
}

// One AI alone, in each of its looks
let at = NOW;
const one = async (name, who, answer, by, want) => {
  const key = who.aiBaseUrl ? "openai|" + who.aiBaseUrl : who.aiBackend === "acp" ? "acp|" + who.aiModel : who.aiBackend;
  at += 10 * 60e3; await L("quota", [who], { [key]: answer }, by ? { [key]: by } : {}, at);
  await open(); await L("quotaIn"); await sleep(120);
  if (want) eq(name, (await card()).replace(/\d\d:\d\d 查的 |at \d\d:\d\d /, ""), want);
  await shot("one-" + name.replace(/\W+/g, "-")); await press("Escape"); await sleep(60);
  if (PHONE && await card()) { await page.touchscreen.tap(195, 40); await sleep(80); }
};
const T = (zh, en) => (EN ? en : zh);
await one("DeepSeek", web(DS), yuan, use(8, 19300), T("DeepSeek 正在用 ¥ 23.60 账户余额 TeX Lantern 今天用的 DeepSeek 8 次 19,300 token", "DeepSeek In use ¥ 23.60 Account balance Used by TeX Lantern today DeepSeek 8 times 19,300 tokens"));
await one("OpenRouter", web(OR), { kind: "key", left: { amount: "4.20", currency: "USD" }, limit: { amount: "10.00", currency: "USD" }, part: 42, every: "monthly" }, use(5, 9100), T("OpenRouter 正在用 $ 4.20 这个 Key 上限 $ 10，每月重置 账户余额在官网看 TeX Lantern 今天用的 OpenRouter 5 次 9,100 token", "OpenRouter In use $ 4.20 Limit of this key: $ 10, resets monthly Account balance: see its own page Used by TeX Lantern today OpenRouter 5 times 9,100 tokens"));
await one("OpenAI cannot be asked", web(OA), null, use(6, 14700), T("OpenAI 正在用 额度请到官网查看 这家暂时不能在这里查 打开 OpenAI 的用量页面 TeX Lantern 今天用的 OpenAI 6 次 14,700 token", "OpenAI In use See its own page for what is left This one cannot be asked from here yet Open the usage page of OpenAI Used by TeX Lantern today OpenAI 6 times 14,700 tokens"));
if (!PHONE) {
  await one("two currencies", web(DS), { kind: "balance", money: [...yuan.money, { amount: "1.05", currency: "USD" }] }, null, T("DeepSeek 正在用 ¥ 23.60 $ 1.05 账户余额 TeX Lantern 今天用的 今天还没用过", "DeepSeek In use ¥ 23.60 $ 1.05 Account balance Used by TeX Lantern today Nothing yet today"));
  await one("Copilot", ai("acp", { aiModel: "copilot" }), { kind: "windows", windows: [win(null, 72, Date.UTC(2027, 0, 1), "", true)] }, use(4, 0, 5200), T("GitHub Copilot 正在用 这个周期 还剩 72% 1 月 1 日重置 TeX Lantern 今天用的 GitHub Copilot 4 次 约 5,200 token", "GitHub Copilot In use This period 72% left resets Jan 1 Used by TeX Lantern today GitHub Copilot 4 times about 5,200 tokens"));
  await one("not found out", ai("claude"), "exit 1", use(12, 31400), T("Claude Code 正在用 这次没查到 可能是没联网，或者还没登录 到官网查看 TeX Lantern 今天用的 Claude Code 12 次 31,400 token", "Claude Code In use Not found out this time Maybe no network, or not signed in See its own page Used by TeX Lantern today Claude Code 12 times 31,400 tokens"));
}
if (PHONE) {
  at += 10 * 60e3; await L("quota", [web(DS), web(OR)], { ["openai|" + DS]: yuan, ["openai|" + OR]: "BAD_KEY" }, {}, at);
  await open(); await L("quotaIn"); await sleep(120);
  eq("on a phone: at the bottom of the screen, whole", await page.evaluate(() => { const r = document.querySelector(".tl-quota").getBoundingClientRect(); return [r.left >= 0, r.right <= innerWidth, innerHeight - r.bottom < 20]; }), [true, true, true]);
  const xy = await L("at", ".tl-quota-row"); await page.touchscreen.tap(...xy); await sleep(100);
  eq("a tap opens the other one", (await text(".tl-quota-inner"))[0]?.startsWith(T("这次没查到 API key 没填，或者不对了", "Not found out this time The API key")), true);
  await shot("phone-open");
  await page.touchscreen.tap(...(await L("at", ".tl-quota-switch"))); await sleep(150);
  eq("换成它", (await L("inUse")).base, OR);
}
await finish();
