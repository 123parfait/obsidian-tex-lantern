// Settings rows for a model on this computer (Ollama, LM Studio): which program, its address, a check, the model.
// Plain http to this computer only; no key; nothing leaves the computer.
import type { AiProvider } from "../ai/provider";
import { listModels } from "../ai/providers/openai";
import { listedModels, webCheck } from "../ai/web-check";
import { T } from "../i18n";
import { addPicker } from "./picker";
import type { Row } from "./row";
import type { RowsHost } from "./ai-rows";
import { modelRow } from "./model-row";
import { LOCAL_MODELS } from "./ai-way";
import { modelsFor } from "../ai/providers/openai";

export function localRows(tab: RowsHost, provider: AiProvider): Row[] {
  const p = tab.ctx, s = p.settings;
  const ready = () => { s.aiReady = !!s.aiBaseUrl; void p.saveNow().then(() => p.checkAiNow()); };
  const OTHER = "\u0000other";
  const known = LOCAL_MODELS.find(m => s.aiBaseUrl.replace(/\/+$/, "") === m.base);
  const redraw: (() => void)[] = [];
  const models = () => modelsFor(s.aiBaseUrl, listedModels(s));
  return [
    { name: T("哪个程序", "Which program"), desc: T("先在电脑上装好并打开它，下载一个模型。TeX Lantern 只连这台电脑上的地址，不需要 key，文字不出电脑。", "Install and open it on this computer first, and download a model. TeX Lantern only talks to an address on this computer: no key, nothing leaves the computer."),
      build: st => addPicker(st, [...LOCAL_MODELS.map(m => ({ value: m.id, label: m.name })), { value: OTHER, label: T("别的（自己填地址）", "Other (type the address)") }],
        known?.id ?? OTHER, v => {
          const m = LOCAL_MODELS.find(x => x.id === v);
          if (m) { s.aiBaseUrl = m.base; s.aiModel = ""; s.aiModelDeep = null; }
          p.ai.stop(); ready(); tab.refresh();
        }) },
    { name: T("地址", "Address"), desc: T("选了上面的程序会自动填好（http://localhost 开头）。", "Filled in when you pick a program above (starts with http://localhost)."),
      build: st => void st.addText(t => t.setPlaceholder("http://localhost:11434/v1").setValue(s.aiBaseUrl).onChange(v => { s.aiBaseUrl = v.trim(); ready(); })) },
    { name: T("检测", "Check"), cls: "tl-usage", desc: T("点「检测」：看程序有没有在运行、有哪些模型，再让它回答一句。", "Click Check: is the program running, which models does it have, then one short answer."),
      build: st => void st.addButton(b => b.setButtonText(T("检测", "Check")).onClick(async () => {
        b.setDisabled(true);
        const lines: string[] = [];
        st.setDesc(T("检测中…", "Checking…"));
        await webCheck({ settings: s, apiKey: () => "", list: listModels, ask: (q, how) => p.ai.ask(q, how), save: () => { void p.saveNow(); } },
          line => { lines.push(line); st.setDesc(lines.join("\n")); });
        redraw.forEach(f => f());
        void p.checkAiNow();
        b.setDisabled(false);
      })) },
    modelRow(p, provider, models, draw => { redraw.push(draw); }, false,
      T("选你下载好的模型。小的更快；在你自己的电脑上运行，不按次数收费。", "Pick a model you downloaded. A small one is faster; it runs on your own computer and costs nothing per use.")),
  ];
}
