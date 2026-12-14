// The whole path from typed text to the gray text shown, through the plugin's own SuggestionService
// (src/services/suggestion-service.ts): rules, structure words, whole-formula guesses, what was learned from notes,
// AI answers already cached, habit ranking, your own versions and notation, then what is shown (hint, keys, fading).
import { eq } from "./harness";
import { fakeApp } from "./fake-app";
import { setLang } from "../src/i18n";
import type { TextAt } from "../src/services/suggestion-service";

/** Text before the cursor (the last line is the current line), optional text after it on the same line. */
const at = (before: string, after = "", nextLine: string | null = null): TextAt =>
  ({ textBefore: before, lineBefore: before.split("\n").pop()!, lineAfter: after, nextLine, pos: before.length, scene: "" });
const ids = (app: ReturnType<typeof fakeApp>, before: string, after = "") => app.service.candidates(at(before, after)).map(s => s.id);
const top = (app: ReturnType<typeof fakeApp>, before: string, after = "") => app.service.candidates(at(before, after))[0];

setLang("zh");
{
  const app = fakeApp();
  eq("service: # → title", top(app, "#")?.id, "heading");
  eq("service: words for a structure on an empty line", top(app, "表格")?.id.startsWith("intent"), true);
  eq("service: named formula guessed right after $", top(app, "由勾股定理可得 $")?.label, "a^2 + b^2 = c^2");
  eq("service: code block stays quiet for structure words", ids(app, "```\n表格"), []);
  eq("service: plain sentence → nothing", ids(app, "今天天气不错"), []);
}
{
  // Formulas from your notes: offered after $, and as longer completions inside a formula
  const app = fakeApp(["动能 $E_k=\\frac{1}{2}mv^2$ 是这样。", "再写一次 $E_k=\\frac{1}{2}mv^2$。"]);
  const got = app.service.candidates(at("$E_k"));
  eq("service: a formula from your notes completes inside $", got.some(s => s.id.startsWith("learned") && s.insert.includes("frac")), true);
  app.settings.learnFromVault = false;
  eq("service: learning off → nothing learned", app.service.candidates(at("$E_k")).some(s => s.id.startsWith("learned")), false);
}
{
  // Your notation: you write \dfrac in your notes, so a suggested \frac becomes \dfrac
  const notes = Array.from({ length: 6 }, (_, i) => `第${i}个 $\\dfrac{a_${i}}{b}$`);
  const app = fakeApp(notes);
  const frac = app.service.candidates(at("$a/b")).find(s => s.insert.includes("frac"));
  eq("service: your notation (\\dfrac) is used", frac?.insert.includes("\\dfrac"), true);
  app.settings.styleRewrite = false;
  const plain = app.service.candidates(at("$a/b")).find(s => s.insert.includes("frac"));
  eq("service: notation off → \\frac as is", plain?.insert.includes("\\dfrac"), false);
}
{
  // Your own version: you took a suggestion and changed it right away → next time yours is offered
  const app = fakeApp();
  const first = top(app, "$a/b");
  const plain = first.insert.replace(/§/g, "");
  eq("service: learnEdit takes your version", app.habits.learnEdit(plain, plain.replace("\\frac", "\\tfrac")), true);
  eq("service: your version is offered", top(app, "$a/b").insert.includes("\\tfrac"), true);
}
{
  // Habits: what you picked after the same input comes first
  const app = fakeApp();
  const list = app.service.candidates(at("$\\al"));
  if (list.length > 1) {
    const second = list[1].id;
    app.habits.pick("\\al", second);
    app.habits.pick("\\al", second);
    eq("service: picked one ranks first next time", top(app, "$\\al")?.id, second);
  } else eq("service: \\al has a candidate", list.length, 1);
  // Muted (Esc often) → not shown at all
  app.habits.d.muted.push("heading");
  eq("service: muted suggestion is gone", ids(app, "#").includes("heading"), false);
}
{
  // AI answers already in the cache appear only when AI may run by itself
  const app = fakeApp();
  const key = "三相交流电压公式";
  app.ai.set(key, { tex: "u_a=U_m\\sin(\\omega t)", name: "三相电压" });
  eq("service: AI guess hidden while AI is off", ids(app, key + " $").includes("ai-formula"), false);
  app.aiOn = true;
  eq("service: cached AI guess shown at $", ids(app, key + " $").includes("ai-formula"), true);
  // Messy plain-text math: the cached AI rewrite replaces the whole span
  const messy = "三十除以12，除以16乘以300等于";
  app.ai.set("rewrite:三十除以12，除以16乘以300等于", { tex: "30\\div12\\div16\\times300=", name: "" });
  const r = app.service.candidates(at("结果是" + messy)).find(s => s.id === "ai-rewrite");
  eq("service: AI rewrite of messy math", r ? r.insert.includes("\\div") : "none", true);
}
{
  // Inside the properties block: tags you used before
  const app = fakeApp(["---\ntags: [电机]\n---\n正文"]);
  const got = app.service.candidates(at("---\ntags: [电"));
  eq("service: tag from your notes in properties", got.some(s => s.insert.includes("机")), true);
}
{
  // What is shown: hint with the user's keys, faded once learned, English text, hint-only counted as seen
  const app = fakeApp();
  const s = top(app, "#");
  const shown = app.service.shown(s);
  eq("service: shown hint is the rule's plain words", shown.hint.includes("标题"), true);
  app.settings.learned[s.id] = app.settings.fadeAfter;
  eq("service: hint fades once learned", app.service.shown(s).hint, "");
  app.settings.showHints = false;
  app.settings.learned = {};
  eq("service: hints off → no hint, text kept", [app.service.shown(s).hint, app.service.shown(s).insert], ["", s.insert]);
  app.settings.showHints = true;
  setLang("en");
  eq("service: English hint", /[一-鿿]/.test(app.service.shown(s).hint), false);
  setLang("zh");
  const hintOnly = { ...s, id: "test-hint", insert: "", pos: 7 };
  const saves0 = app.saves;
  app.service.shown(hintOnly); app.service.shown(hintOnly);
  eq("service: hint-only counted once per place", [app.settings.learned["test-hint"], app.saves - saves0], [1, 1]);
}
