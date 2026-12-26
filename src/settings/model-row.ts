// The model row of the AI settings: a list to pick from, or "Other…" to type any model name.
import type { AiCtx } from "../plugin-context";
import { MODEL_NAME, type AiProvider, type ModelChoice } from "../ai/provider";
import { addPicker } from "./picker";
import { LANG, T } from "../i18n";
import type { Row } from "./row";

const SAME = "\u0000same", CUSTOM = "\u0000custom";

/**
 * list = the models to offer; drawn(draw) gets the function that draws the row again (after the list changed).
 * hint = said under it instead of the provider's own words.
 * deep = the row for deep requests (";;;"): the same model as quick ones unless another is picked here.
 */
export function modelRow(p: AiCtx, provider: AiProvider, list: () => ModelChoice[], drawn: (draw: () => void) => void, deep = false, hint?: string): Row {
  const s = p.settings;
  const get = () => (deep ? s.aiModelDeep : s.aiModel);
  const set = (v: string | null) => { if (deep) s.aiModelDeep = v; else s.aiModel = v ?? ""; void p.saveNow(); p.ai.stop(); };
  const name = deep ? T("讨论问题（;;;）用的模型", "Model for Ask (;;;)") : T("模型", "Model");
  const desc = deep
    ? T("真的要深入想的问题才用它（「思考」是自动时，改几个字、翻译这类小事仍用上面那个）。可以选一个更强的模型，更慢，也更费额度；不选就和上面用同一个。", "Used only when a question is really thought through (with Thinking on Auto, small things such as wording or a translation still use the one above). It can be a stronger model, slower and with more quota; otherwise it is the one above.")
    : hint ?? (LANG === "en" ? provider.modelHint.en : provider.modelHint.zh);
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
      // Only letters, digits and . _ : / @ + - are kept (code review 12-22): the name goes to a program as an argument
      if (custom || !known) model.addText(t => t.setPlaceholder(T("模型名", "model name")).setValue(now ?? "")
        .onChange(v => {
          const ok = MODEL_NAME.test(v.trim());
          t.inputEl.toggleClass("tl-bad-input", !ok);
          t.inputEl.title = ok ? "" : T("模型名只能有字母、数字和 . _ : / @ + -", "A model name may only hold letters, digits and . _ : / @ + -");
          if (ok) set(v.trim());
        }));
    };
    draw();
    drawn(draw);
  } };
}
