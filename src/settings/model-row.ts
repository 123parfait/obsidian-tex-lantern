// The model row of the AI settings: a list to pick from, or "Other…" to type any model name.
import type { AiCtx } from "../plugin-context";
import type { AiProvider, ModelChoice } from "../ai/provider";
import { addPicker } from "./picker";
import { LANG, T } from "../i18n";
import type { Row } from "./row";

/** list = the models to offer; drawn(draw) gets the function that draws the row again (after the list changed). */
export function modelRow(p: AiCtx, provider: AiProvider, list: () => ModelChoice[], drawn: (draw: () => void) => void): Row {
  const s = p.settings;
  return { name: T("模型", "Model"), desc: LANG === "en" ? provider.modelHint.en : provider.modelHint.zh, build: model => {
    let custom = false;
    const draw = () => {
      model.controlEl.empty();
      const models = list();
      const known = models.some(m => m.id === s.aiModel);
      const actual = s.aiModels[provider.id]?.actual; // "Default" says which model it was at the last Check
      const opts = [...models.map(m => ({ value: m.id, label: (LANG === "en" ? m.label.en : m.label.zh) + (!m.id && actual ? `: ${actual}` : "") })), { value: "\u0000custom", label: T("自己填…", "Other…") }];
      addPicker(model, opts, known && !custom ? s.aiModel : "\u0000custom", v => {
        custom = v === "\u0000custom";
        if (!custom) { s.aiModel = v; void p.saveNow(); p.ai.stop(); }
        draw();
      }, T("自己填：", "Other: ") + (s.aiModel || "—"));
      if (custom || !known) model.addText(t => t.setPlaceholder(T("模型名", "model name")).setValue(s.aiModel)
        .onChange(v => { s.aiModel = v.trim(); void p.saveNow(); p.ai.stop(); }));
    };
    draw();
    drawn(draw);
  } };
}
