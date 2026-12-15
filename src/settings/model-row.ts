// The model row of the AI settings: a list to pick from, or "Other…" to type any model name.
import type { AiCtx } from "../plugin-context";
import type { AiProvider, ModelChoice } from "../ai/provider";
import { addPicker } from "./picker";
import { LANG, T } from "../i18n";
import type { Row } from "./row";

const SAME = "\u0000same", CUSTOM = "\u0000custom";

/**
 * list = the models to offer; drawn(draw) gets the function that draws the row again (after the list changed).
 * deep = the row for deep requests (";;;"): the same model as quick ones unless another is picked here.
 */
export function modelRow(p: AiCtx, provider: AiProvider, list: () => ModelChoice[], drawn: (draw: () => void) => void, deep = false): Row {
  const s = p.settings;
  const get = () => (deep ? s.aiModelDeep : s.aiModel);
  const set = (v: string | null) => { if (deep) s.aiModelDeep = v; else s.aiModel = v ?? ""; void p.saveNow(); p.ai.stop(); };
  const name = deep ? T("深度分析（;;;）用的模型", "Model for deep requests (;;;)") : T("模型", "Model");
  const desc = deep
    ? T("三个分号是让 AI 仔细想。可以给它选一个更强的模型（更慢，也更费额度）；不选就和上面用同一个。", "Three semicolons ask AI to think it through. You can give it a stronger model (slower, more quota); otherwise it uses the one above.")
    : LANG === "en" ? provider.modelHint.en : provider.modelHint.zh;
  return { name, desc, build: model => {
    let custom = false;
    const draw = () => {
      model.controlEl.empty();
      const models = list(), now = get();
      const known = now === null || models.some(m => m.id === now);
      const actual = s.aiModels[provider.id]?.actual; // "Default" says which model it was at the last Check
      const opts = [...(deep ? [{ value: SAME, label: T("和上面一样", "Same as above") }] : []),
        ...models.map(m => ({ value: m.id, label: (LANG === "en" ? m.label.en : m.label.zh) + (!m.id && actual ? `: ${actual}` : "") })), { value: CUSTOM, label: T("自己填…", "Other…") }];
      addPicker(model, opts, known && !custom ? now ?? SAME : CUSTOM, v => {
        custom = v === CUSTOM;
        if (!custom) set(v === SAME ? null : v);
        draw();
      }, T("自己填：", "Other: ") + (now || "—"));
      if (custom || !known) model.addText(t => t.setPlaceholder(T("模型名", "model name")).setValue(now ?? "")
        .onChange(v => set(v.trim())));
    };
    draw();
    drawn(draw);
  } };
}
