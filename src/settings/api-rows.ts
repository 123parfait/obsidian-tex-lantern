// Settings rows for a web AI service with the user's own API key (DeepSeek, Qwen, Kimi, Zhipu… or any OpenAI-compatible
// address): which service, its address, the key, the model, and exactly what gets sent where.
import type { AiCtx } from "../plugin-context";
import type { AiProvider } from "../ai/provider";
import { API_PRESETS, apiBase, modelsFor, presetOf } from "../ai/providers/openai";
import { addPicker } from "./picker";
import { LANG, T } from "../i18n";
import type { Row } from "./row";
import type { RowsHost } from "./ai-rows";
import { modelRow } from "./model-row";

/** Address and key are filled in (whether the key works shows at the first request). */
export const webReady = (p: AiCtx): boolean => !!apiBase(p.settings.aiBaseUrl) && !!p.apiKey();

export function webRows(tab: RowsHost, provider: AiProvider): Row[] {
  const p = tab.ctx, s = p.settings;
  const ready = () => { s.aiReady = webReady(p); void p.saveNow().then(() => p.checkAiNow()); };
  const preset = presetOf(s.aiBaseUrl);
  const CUSTOM = "\u0000custom";
  return [
    { name: T("哪家服务", "Service"), desc: T("选你有账号的那家。还没有的话：去它的开放平台注册、充一点钱、创建一个 API key，再填到下面。", "Pick the one you have an account with. If none yet: sign up on its developer platform, add a little credit, create an API key and paste it below."),
      build: st => addPicker(st, [...API_PRESETS.map(x => ({ value: x.id, label: LANG === "en" ? x.name.en : x.name.zh })), { value: CUSTOM, label: T("别的（自己填地址）", "Other (type the address)") }],
        preset?.id ?? CUSTOM, v => {
          const x = API_PRESETS.find(q => q.id === v);
          if (x) { s.aiBaseUrl = x.base; s.aiModel = x.models[0]; } else if (presetOf(s.aiBaseUrl)) s.aiBaseUrl = "";
          p.ai.stop(); ready(); tab.refresh();
        }) },
    { name: T("地址", "Address"), desc: T("选了上面的服务会自动填好。别的兼容 OpenAI 的服务，填它文档里的 base URL（https 开头）。", "Filled in when you pick a service above. For another OpenAI-compatible service, paste the base URL from its docs (starting with https)."),
      build: st => void st.addText(t => t.setPlaceholder("https://…").setValue(s.aiBaseUrl).onChange(v => { s.aiBaseUrl = v.trim(); ready(); })) },
    { name: "API key", desc: T("存在 Obsidian 的密钥存储里（Obsidian 1.11.4 及以上），不写进插件的设置文件；更老的 Obsidian 存在插件的设置文件 data.json 里。只随请求发给上面的地址，不会发给别人。",
      "Kept in Obsidian's secret storage (Obsidian 1.11.4 and newer), not in the plugin's settings file; on older Obsidian it is kept in the plugin's data.json. It is only sent, with each request, to the address above."),
      build: st => void st.addText(t => {
        t.inputEl.type = "password";
        t.setPlaceholder("sk-…").setValue(p.apiKey()).onChange(v => { void p.setApiKey(v).then(ready); });
      }) },
    modelRow(p, provider, () => modelsFor(s.aiBaseUrl), () => { /* the list follows the address: drawn again on refresh */ }),
    { name: T("发出去的是什么", "What is sent"), cls: "tl-usage", desc: T(
      "每次问 AI，光标附近的一小段文字（和用 Claude Code 时一样，最多一两千字）会从你的电脑直接发到上面的地址，按那家服务的价格从你的余额里扣。TeX Lantern 没有自己的服务器，中间不经过任何人。那家服务怎么处理这些文字，看它自己的隐私政策。",
      "Each AI request sends a short piece of text near the cursor (the same as with Claude Code, at most a couple of thousand characters) straight from your computer to the address above, billed from your balance at that service's prices. TeX Lantern has no server of its own and nobody sits in between. How that service handles the text is up to its own privacy policy.") },
  ];
}
