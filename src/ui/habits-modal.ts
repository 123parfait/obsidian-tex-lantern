// "我的习惯": everything TeX Lantern has learned about how you type, with a way to delete any of it,
// export it, bring it to another device, or start over. All of it lives only on this device.
import { Modal, Notice, Setting } from "obsidian";
import type { AppCtx, LearningCtx } from "../plugin-context";
import { T } from "../i18n";
import { HabitData, emptyHabits } from "../learning/habits";
import { CHOICES } from "../learning/style";
import { LANG } from "../i18n";

/** A readable name for a suggestion id ("cmd:frac" → \frac, "intent:table" → table). */
export function labelOf(id: string): string {
  const [kind, rest] = id.includes(":") ? [id.slice(0, id.indexOf(":")), id.slice(id.indexOf(":") + 1)] : ["", id];
  if (kind === "cmd") return "\\" + rest;
  if (kind === "env") return "\\begin{" + rest + "}";
  if (kind) return rest;
  return id;
}

/** Turn pasted text into habit data, or null if it is not an export from TeX Lantern. */
export function readHabits(text: string): HabitData | null {
  try {
    const j = JSON.parse(text) as Partial<HabitData> & { texLanternHabits?: number };
    if (!j || typeof j !== "object" || !j.texLanternHabits) return null;
    const d = emptyHabits();
    for (const k of Object.keys(d) as (keyof HabitData)[]) if (j[k] && typeof j[k] === typeof d[k]) (d as unknown as Record<string, unknown>)[k] = j[k];
    if (!Array.isArray(d.muted)) d.muted = [];
    if (!Array.isArray(d.answers)) d.answers = [];
    return d;
  } catch { return null; }
}

export class HabitsModal extends Modal {
  constructor(readonly plugin: LearningCtx & AppCtx) { super(plugin.app); }

  onOpen() { this.draw(); }

  private get d() { return this.plugin.settings.habits; }
  private save() { this.plugin.saveSoon(); }

  private draw() {
    const el = this.contentEl, d = this.d, p = this.plugin;
    el.empty();
    this.titleEl.setText(T("我的习惯", "My habits"));
    el.createEl("p", { cls: "setting-item-description", text: T(
      "这些是 TeX Lantern 从你打字里记住的东西，只存在这台设备上，不会上传。不想要的点 × 删掉。",
      "What TeX Lantern has learned from your typing. It stays on this device and is never uploaded. Click × to forget an item.") });

    new Setting(el).setName(T("从我的选择里学", "Learn from my choices"))
      .setDesc(T("关掉后不再记新的，下面已经记住的照样用", "Off: nothing new is kept; what is below is still used"))
      .addToggle(t => t.setValue(p.settings.learnHabits).onChange(v => { p.settings.learnHabits = v; this.save(); }));

    const section = (title: string, empty: string, rows: { text: string; forget: () => void }[]) => {
      new Setting(el).setName(title).setHeading();
      if (!rows.length) { el.createDiv({ cls: "tl-habit-empty", text: empty }); return; }
      const list = el.createDiv({ cls: "tl-habit-list" });
      for (const r of rows.slice(0, 40)) {
        const row = list.createDiv({ cls: "tl-habit-row" });
        row.createSpan({ text: r.text });
        row.createEl("button", { text: "×", attr: { "aria-label": T("忘掉这条", "Forget this") } }).onclick = () => { r.forget(); this.save(); this.draw(); };
      }
      if (rows.length > 40) list.createDiv({ cls: "tl-habit-empty", text: T(`还有 ${rows.length - 40} 条没列出`, `${rows.length - 40} more not shown`) });
    };
    const times = (n: number) => T(`${n} 次`, n === 1 ? "once" : `${n} times`);

    const picks = Object.entries(d.picks).flatMap(([key, m]) => Object.entries(m).map(([id, n]) => ({ key, id, n })))
      .sort((a, b) => b.n * p.habits.weight(b.id) - a.n * p.habits.weight(a.id));
    section(T("你常选的", "What you usually pick"), T("还没有。用 Tab 接受提示后，这里会记下你的选择。", "Nothing yet. Accept suggestions with Tab and your choices show up here."),
      picks.map(x => ({ text: T(`打「${x.key}」时选 ${labelOf(x.id)}（${times(x.n)}）`, `After “${x.key}”: ${labelOf(x.id)} (${times(x.n)})`),
        forget: () => { delete d.picks[x.key][x.id]; if (!Object.keys(d.picks[x.key]).length) delete d.picks[x.key]; } })));

    const scenes = Object.entries(d.scenes).flatMap(([folder, m]) => Object.entries(m).map(([id, n]) => ({ folder, id, n }))).sort((a, b) => b.n - a.n);
    section(T("在不同文件夹里", "In different folders"), T("还没有。", "Nothing yet."),
      scenes.map(x => ({ text: T(`在「${x.folder || "根目录"}」常用 ${labelOf(x.id)}（${times(x.n)}）`, `In “${x.folder || "vault root"}”: ${labelOf(x.id)} (${times(x.n)})`),
        forget: () => { delete d.scenes[x.folder][x.id]; if (!Object.keys(d.scenes[x.folder]).length) delete d.scenes[x.folder]; } })));

    const seq = Object.entries(d.seq).flatMap(([from, m]) => Object.entries(m).map(([id, n]) => ({ from, id, n }))).sort((a, b) => b.n - a.n);
    section(T("接下来常用的", "What usually comes next"), T("还没有。", "Nothing yet."),
      seq.map(x => ({ text: T(`用完 ${labelOf(x.from)} 接着用 ${labelOf(x.id)}（${times(x.n)}）`, `After ${labelOf(x.from)}: ${labelOf(x.id)} (${times(x.n)})`),
        forget: () => { delete d.seq[x.from][x.id]; if (!Object.keys(d.seq[x.from]).length) delete d.seq[x.from]; } })));

    section(T("你改过的写法", "Your own versions"), T("还没有。接受提示后马上改一改，下次就按你改的给。", "Nothing yet. Change a suggestion right after accepting it, and next time it comes your way."),
      Object.entries(d.edits).reverse().map(([a, b]) => ({ text: `${a}  →  ${b}`, forget: () => { delete d.edits[a]; } })));

    section(T("收下过的 AI 答案（以后类似的话直接用，不花额度）", "AI answers you took (reused for similar words, free)"),
      T("还没有。收下 AI 猜的公式后，下次说法差不多时就在本地直接给出。", "Nothing yet. Once you take a formula AI guessed, similar words later get it locally."),
      [...d.answers].reverse().map(r => ({ text: `${r.kind === "rewrite" ? "✎ " : ""}${r.intent}  →  ${r.tex.length > 60 ? r.tex.slice(0, 60) + "…" : r.tex}` + (r.uses ? T(`（省下 ${times(r.uses)}）`, ` (saved ${times(r.uses)})`) : ""),
        forget: () => { d.answers = d.answers.filter(x => x !== r); } })));

    section(T("你写在自己说法后面的公式", "Formulas you write after your own words"),
      T("还没有。在同一个说法后面写过两次同一条公式（比如「三相功率 $P=…$」），再打这个说法就会提示它。", "Nothing yet. Write the same formula after the same words twice (like “Ohm's law: $V=IR$”), and those words bring it back."),
      [...d.mine].sort((a, b) => b.t - a.t).map(e => ({ text: `${e.name}  →  ${e.tex.length > 60 ? e.tex.slice(0, 60) + "…" : e.tex}` + (e.lines.length < 2 ? T("（写过 1 次，再写一次就会提示）", " (written once; once more and it is offered)") : ""),
        forget: () => { d.mine = d.mine.filter(x => x !== e); } })));

    section(T("你教的缩写", "Shortcuts you taught"), T(`还没有。打 ${p.settings.askTrigger}sxgl 就是三相功率 再按 Tab，就能教它一个。`, `None yet. Type ${p.settings.askTrigger}ohm means Ohm’s law and press Tab to teach one.`),
      Object.entries(d.short).reverse().map(([a, to]) => ({ text: `${a}  →  ${to}`, forget: () => { delete d.short[a]; } })));

    section(T("你自己的说法", "Your own words"), T("还没有。", "Nothing yet."),
      Object.entries(d.words).map(([w, kind]) => ({ text: `${w} → ${kind}`, forget: () => { delete d.words[w]; } })));

    // Notation, read from the notes
    new Setting(el).setName(T("你的公式写法", "How you write formulas")).setHeading();
    const style = p.settings.learnFromVault ? p.learner.style() : [];
    const picked = CHOICES.filter(c => style.includes(c.id));
    el.createDiv({ cls: "tl-habit-empty", text: !p.settings.learnFromVault
      ? T("“从我的笔记里学”关着，所以没有读你的写法。", "“Learn from my notes” is off, so your notation is not read.")
      : picked.length ? picked.map(c => "• " + (LANG === "en" ? c.en : c.zh)).join("\n") : T("笔记里还看不出明显的偏好。", "No clear preference in your notes yet.") });
    new Setting(el).setName(T("按我的写法给提示", "Suggest in my notation"))
      .setDesc(T("比如你习惯 \\dfrac，提示里的分数也用 \\dfrac；也会告诉 AI 你的写法", "E.g. if you use \\dfrac, suggested fractions use it too; AI is told as well"))
      .addToggle(t => t.setValue(p.settings.styleRewrite).onChange(v => { p.settings.styleRewrite = v; this.save(); }));

    section(T("不再提示的", "Hints you turned off"), T("没有。", "None."),
      d.muted.map(id => ({ text: labelOf(id) + T("（点 × 恢复）", " (× brings it back)"), forget: () => { d.muted = d.muted.filter(x => x !== id); delete d.skips[id]; } })));

    // Export / import / reset
    new Setting(el).setName(T("带到别的设备 / 重新开始", "Move to another device / start over")).setHeading();
    new Setting(el).setName(T("导出", "Export")).setDesc(T("复制成一段文字，在另一台设备的这里粘贴导入", "Copies everything as text; paste it here on another device"))
      .addButton(b => b.setButtonText(T("复制", "Copy")).onClick(() => {
        void navigator.clipboard.writeText(JSON.stringify({ texLanternHabits: 1, ...d }))
          .then(() => new Notice(T("已复制", "Copied")), () => new Notice(T("复制失败", "Could not copy")));
      }));
    let pasted = "";
    new Setting(el).setName(T("导入", "Import")).setDesc(T("粘贴导出的文字，会替换现在的习惯", "Paste exported text; it replaces the current habits"))
      .addTextArea(t => t.setPlaceholder("{ \"texLanternHabits\": 1, … }").onChange(v => { pasted = v; }))
      .addButton(b => b.setButtonText(T("导入", "Import")).onClick(() => {
        const data = readHabits(pasted);
        if (!data) { new Notice(T("这不是 TeX Lantern 导出的内容", "This is not a TeX Lantern export")); return; }
        p.replaceHabits(data); this.draw(); new Notice(T("已导入", "Imported"));
      }));
    new Setting(el).setName(T("全部清空", "Forget everything")).setDesc(T("清掉上面所有习惯，从头学起（笔记不受影响）", "Clears all the habits above and starts learning again (your notes are untouched)"))
      .addButton(b => b.setButtonText(T("清空", "Clear")).setClass("mod-warning").onClick(() => { p.replaceHabits(emptyHabits()); this.draw(); }));
  }

  onClose() { this.contentEl.empty(); }
}
