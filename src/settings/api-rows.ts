// Settings rows for a web AI service with the user's own API key (DeepSeek, Qwen, OpenAI, Claude, Gemini… or any OpenAI-compatible
// address): which service, its address, the key, the model, and exactly what gets sent where.
import type { AiCtx } from "../plugin-context";
import type { AiProvider } from "../ai/provider";
import { API_PRESETS, apiBase, listModels, modelsFor, nearby, presetOf, presetsFor } from "../ai/providers/openai";
import { platform } from "../platform";
import { listedModels, webCheck } from "../services/web-check";
import { addPicker } from "./picker";
import { LANG, T } from "../i18n";
import type { Row } from "./row";
import type { RowsHost } from "./ai-rows";
import { modelRow } from "./model-row";

/** Address and key are filled in (whether the key works shows at the first request). */
export const webReady = (p: AiCtx): boolean => { const b = apiBase(p.settings.aiBaseUrl); return !!b && (!!p.apiKey() || nearby(b)); };

export function webRows(tab: RowsHost, provider: AiProvider): Row[] {
  const p = tab.ctx, s = p.settings;
  const ready = () => { s.aiReady = webReady(p); void p.saveNow().then(() => p.checkAiNow()); };
  const preset = presetOf(s.aiBaseUrl);
  const CUSTOM = "\u0000custom";
  const models = () => modelsFor(s.aiBaseUrl, listedModels(s));
  const redraw: (() => void)[] = [];
  return [
    { name: T("哪家服务", "Service"), desc: T("选你有账号的那家。还没有的话：去它的开放平台注册、充一点钱、创建一个 API key，再填到下面。", "Pick the one you have an account with. If none yet: sign up on its developer platform, add a little credit, create an API key and paste it below."),
      build: st => addPicker(st, [...presetsFor(LANG).map(x => ({ value: x.id, label: LANG === "en" ? x.name.en : x.name.zh })), { value: CUSTOM, label: T("别的（自己填地址）", "Other (type the address)") }],
        preset?.id ?? CUSTOM, v => {
          const x = API_PRESETS.find(q => q.id === v);
          if (x) { s.aiBaseUrl = x.base; s.aiModel = x.models[0]; s.aiModelDeep = null; } else if (presetOf(s.aiBaseUrl)) s.aiBaseUrl = "";
          p.ai.stop(); ready(); tab.refresh();
        }) },
    { name: T("地址", "Address"), desc: T("选了上面的服务会自动填好。别的兼容 OpenAI 的服务，填它文档里的 base URL（https 开头；本机或局域网的模型，比如 Ollama、LM Studio，可以用 http）。", "Filled in when you pick a service above. For another OpenAI-compatible service, paste the base URL from its docs (starting with https; a model on this computer or your own network, like Ollama or LM Studio, may use http)."),
      build: st => void st.addText(t => t.setPlaceholder("https://…").setValue(s.aiBaseUrl).onChange(v => { s.aiBaseUrl = v.trim(); ready(); })) },
    { name: "API key", desc: T("存在 Obsidian 的密钥存储里（Obsidian 1.11.4 及以上），不写进插件的设置文件；更老的 Obsidian 存在插件的设置文件 data.json 里。只随请求发给上面的地址，不会发给别人。本机或局域网里的模型可以不填。",
      "Kept in Obsidian's secret storage (Obsidian 1.11.4 and newer), not in the plugin's settings file; on older Obsidian it is kept in the plugin's data.json. It is only sent, with each request, to the address above. A model on this computer or your own network may need none.") + (platform.keyNote ? " " + T(platform.keyNote[0], platform.keyNote[1]) : ""),
      build: st => void st.addText(t => {
        t.inputEl.type = "password";
        t.setPlaceholder("sk-…").setValue(p.apiKey()).onChange(v => { void p.setApiKey(v).then(ready); });
      }) },
    { name: T("检测", "Check"), cls: "tl-usage", desc: T("点「检测」：看地址和 key 对不对、这个 key 能用哪些模型，再让它各回答一句（一次快速，一次深度），会用一点点余额。", "Click Check: is the address right, does the key work, which models may it use, then one quick and one deep answer. Uses a tiny bit of your balance."),
      build: st => void st.addButton(b => b.setButtonText(T("检测", "Check")).onClick(async () => {
        b.setDisabled(true);
        const lines: string[] = [T("检测中…", "Checking…")];
        st.setDesc(lines[0]);
        await webCheck({ settings: s, apiKey: () => p.apiKey(), list: listModels, ask: (q, how) => p.ai.ask(q, how), save: () => { void p.saveNow(); } },
          line => { lines.push(line); st.setDesc(lines.slice(1).join("\n")); });
        redraw.forEach(f => f()); // the model lists now hold what the service offers this key
        void p.checkAiNow();
        b.setDisabled(false);
      })) },
    modelRow(p, provider, models, draw => { redraw.push(draw); }),
    modelRow(p, provider, models, draw => { redraw.push(draw); }, true),
  ];
}

/** Exactly what a web service is sent, and where (under 高级). */
export function whatSentRow(): Row {
  return { name: T("发出去的是什么", "What is sent"), cls: "tl-usage", desc: T(
      "每次问 AI，光标附近的一小段文字（和用 Claude Code 时一样，最多一两千字）会从这台设备直接发到你填的地址，按那家服务的价格从你的余额里扣。TeX Lantern 没有自己的服务器，中间不经过任何人。那家服务怎么处理这些文字，看它自己的隐私政策。",
      "Each AI request sends a short piece of text near the cursor (the same as with Claude Code, at most a couple of thousand characters) straight from this device to the address you set, billed from your balance at that service's prices. TeX Lantern has no server of its own and nobody sits in between. How that service handles the text is up to its own privacy policy.") };
}
