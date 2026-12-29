// 「复核」 on a card of 整理资料 (services/card-review.ts, papers/card-lines.ts): the lines AI wrote go against the whole
// document, 我的笔记 never does; what comes back is kept per line on this device; a suggestion is written on the card
// only when you take it, and can be taken back; a line you change yourself has no verdict any more.
import { eq } from "./harness";
import { DEFAULTS } from "../src/settings/settings";

const ok = (name: string, is: boolean, got?: unknown) => eq(name, is || got, true);
import { cardLines, withLine } from "../src/papers/card-lines";
import { docText } from "../src/papers/cite";
import { cardDesk } from "../src/services/card-review";
import { type DocTexts, setDocTexts } from "../src/services/doc-parts";
import { ReviewService, type ReviewHostDeps } from "../src/services/review";
import { useVaultStorage } from "../src/platform/vault-local";

const local = new Map<string, unknown>();
useVaultStorage({ loadLocalStorage: k => local.get(k) ?? null, saveLocalStorage: (k, v) => { if (v === null) local.delete(k); else local.set(k, JSON.parse(JSON.stringify(v))); } });

const PDF = "papers/smith.pdf", CARD = "TeX Lantern/资料/Smith 2022 手冲.md";
const P1 = "We compared pour-over and French press coffee. Pour-over reached an extraction yield of 20.4% at 92 °C.", P2 = "French press reached 18.6% after four minutes. Only one roast level was tested, which limits the study.";
const card = (): Record<string, unknown> => ({
  cssclasses: "tl-source-card", 资料: `[[${PDF}|Pour-over and French press]]`, 作者和年份: "Jane Smith · 2022 · Coffee Letters",
  研究问题: "比较手冲和法压壶的萃取率", 核心结论: "手冲的萃取率最高 20.9%；法压壶是 18.6%", 研究方法: "各冲一次，测萃取率",
  关键数据: [`[[${PDF}#page=1|手冲萃取率 20.4%（92 °C）（第 1 页）]]`, `[[${PDF}#page=2|法压壶 18.6%，四分钟（第 2 页）]]`],
  局限性: "只试了一种烘焙度", 我的笔记: "下周照这个水温再冲一次", tags: ["咖啡/冲煮"], 原文依据: [], 读了哪几页: "全文，共 2 页", 文件指纹: "ab12ab12ab12ab12ab12",
});

const setup = () => {
  const data = card(), file = { path: CARD }, sent: { prompt: string; ok(t: string): void; model?: string }[] = [], settings = { ...DEFAULTS, aiReviewModel: {} as Record<string, string> };
  let told = 0;
  const app = {
    vault: { getFileByPath: (p: string) => (p === CARD ? file : null) },
    metadataCache: { getFileCache: () => ({ frontmatter: data }) },
    fileManager: { processFrontMatter: async (_f: unknown, change: (fm: Record<string, unknown>) => void) => { change(data); } },
  };
  setDocTexts({ full: async (p: string) => (p === PDF ? { text: docText(data, [{ n: 1, text: P1 }, { n: 2, text: P2 }])!, whole: true, pages: 2 } : null) } as unknown as DocTexts);
  const host = { settings: () => settings, saveSoon: () => {}, mayAsk: () => true, ask: (prompt: string, how: { model?: string }) => new Promise<string>(ok => sent.push({ prompt, ok, ...(how.model ? { model: how.model } : {}) })) } as unknown as ReviewHostDeps;
  const rv = new ReviewService(() => host, cardDesk({ app: app as never, docPath: () => PDF }), () => { told++; });
  const wait = async () => { for (let i = 0; i < 12; i++) await new Promise(r => setTimeout(r, 0)); };
  return { data, sent, rv, wait, now: () => rv.of(0, CARD), told: () => told };
};
const lines = (l: object[]) => l.map(x => JSON.stringify(x)).join("\n");

// ── the lines
{
  const { text, lines: got } = cardLines(card(), "zh");
  eq("the lines of a card: what AI wrote, fact by fact, the result and the numbers first; never what is yours", got.map(x => `${x.row}: ${x.say}`),
    ["finding: 手冲的萃取率最高 20.9%", "finding: 法压壶是 18.6%", "data: 手冲萃取率 20.4%（92 °C）", "data: 法压壶 18.6%，四分钟", "question: 比较手冲和法压壶的萃取率", "method: 各冲一次，测萃取率", "limits: 只试了一种烘焙度"]);
  eq("…each stands where it says in their text", got.map(x => text.slice(x.from, x.to)), got.map(x => x.say));
  ok("…我的笔记 is not in it", !text.includes("下周"));
  eq("one line in other words: only that one, the rest of its cell as it was", withLine(card(), "zh", "finding", "手冲的萃取率最高 20.9%", "手冲的萃取率最高 20.4%"), { key: "核心结论", value: "手冲的萃取率最高 20.4%；法压壶是 18.6%" });
  eq("…a number of 关键数据: its link and its page stay", withLine(card(), "zh", "data", "法压壶 18.6%，四分钟", "法压壶 18.6%，4 分钟"), { key: "关键数据", value: [`[[${PDF}#page=1|手冲萃取率 20.4%（92 °C）（第 1 页）]]`, `[[${PDF}#page=2|法压壶 18.6%，4 分钟（第 2 页）]]`] });
  eq("…a line that is not there as it was: nothing", [withLine(card(), "zh", "finding", "手冲最高 21%", "x"), withLine({ ...card(), 核心结论: "同一句；同一句" }, "zh", "finding", "同一句", "x"), withLine(card(), "zh", "data", "法压壶", "x")], [null, null, null]);
}

// ── a look, kept per line
await (async () => {
  const x = setup();
  const p = await x.rv.plan(0, CARD);
  eq("before the click: what it would read, how many lines, and nothing asked", [p?.read.map(r => [r.name, r.pages, r.count]), p?.statements, (p?.tokens ?? 0) > 200, x.sent.length, x.now()], [[["Smith 2022", "1–2", 2]], 7, true, 0, {}]);
  void x.rv.start(0, CARD); await x.wait();
  eq("the click: one request with the whole document and the seven lines, without what is yours", [x.sent.length, [P1, P2].every(p => x.sent[0].prompt.replace(/^<\d+> /gm, "").replace(/\s+/g, " ").includes(p.replace(/\s+/g, " "))), x.sent[0].prompt.includes("1. 手冲的萃取率最高 20.9%\n2. 法压壶是 18.6%\n3. 手冲萃取率 20.4%（92 °C）"), x.sent[0].prompt.includes("下周")], [1, true, true, false]);
  ok("…while it works it says so", (x.now().run ?? "").includes("2 页") && (x.now().run ?? "").includes("7 条"), x.now().run);
  x.sent[0].ok(lines([
    { k: 1, words: "Pour-over reached an extraction yield of 20.4% at 92 °C.", doc: 1, page: 1, why: "原文是 20.4%", verdict: "contradicted", fix: "手冲的萃取率最高 20.4%" },
    { k: 2, words: "French press reached 18.6% after four minutes.", doc: 1, page: 2, why: "", verdict: "supported", fix: "" },
    { k: 3, words: "Pour-over reached an extraction yield of 20.4% at 92 °C.", doc: 1, page: 1, why: "", verdict: "supported", fix: "" },
    { k: 4, words: "French press reached 18.6% after four minutes.", doc: 1, page: 2, why: "", verdict: "supported", fix: "" },
    { k: 5, words: "We compared pour-over and French press coffee.", doc: 1, page: 1, why: "", verdict: "supported", fix: "" },
    { k: 6, words: "", doc: 0, page: 0, why: "没有说各冲了几次", verdict: "not enough", fix: "" },
    { k: 7, words: "Only one roast level was tested, which limits the study.", doc: 1, page: 2, why: "", verdict: "supported", fix: "" },
  ])); await x.wait();
  const r = () => x.now().review!;
  eq("what it said: line by line, each with the document's own sentence and its page", r().items.map(i => [i.is, i.src?.page ?? 0, i.src?.quote ?? "", i.fix ?? ""]),
    [["no", 1, "Pour-over reached an extraction yield of 20.4% at 92 °C.", "手冲的萃取率最高 20.4%"], ["yes", 2, "French press reached 18.6% after four minutes.", ""], ["yes", 1, "Pour-over reached an extraction yield of 20.4% at 92 °C.", ""], ["yes", 2, "French press reached 18.6% after four minutes.", ""],
      ["yes", 1, "We compared pour-over and French press coffee.", ""], ["open", 0, "", ""], ["yes", 2, "Only one roast level was tested, which limits the study.", ""]]);
  eq("…the card itself is as it was", [x.data.核心结论, x.data.我的笔记], ["手冲的萃取率最高 20.9%；法压壶是 18.6%", "下周照这个水温再冲一次"]);

  // 使用修改建议: that line of the card, because you pressed it; and back
  await x.rv.settle(0, CARD, r().items[0].from, "fix");
  eq("使用修改建议: that one line is written on the card, the rest of the cell stays; said so", [x.data.核心结论, r().items[0].did, r().items.length, x.data.我的笔记], ["手冲的萃取率最高 20.4%；法压壶是 18.6%", "fix", 7, "下周照这个水温再冲一次"]);
  await x.rv.settle(0, CARD, r().items[0].from);
  eq("撤回: the line is as it was, and its verdict stands again", [x.data.核心结论, r().items[0].did, r().items[0].is], ["手冲的萃取率最高 20.9%；法压壶是 18.6%", undefined, "no"]);
  await x.rv.settle(0, CARD, r().items[0].from, "keep");
  eq("保留原样: nothing written, said so", [x.data.核心结论, r().items[0].did], ["手冲的萃取率最高 20.9%；法压壶是 18.6%", "keep"]);

  // kept on the device: another session reads it again, a line you change loses its verdict
  const y = setup();
  eq("kept on this device: there again without a request", [y.now().review?.items.length, y.sent.length], [7, 0]);
  y.data.研究方法 = "各冲三次，测萃取率";
  eq("a line you changed has no verdict any more, the others keep theirs", [y.now().review?.items.length, y.now().review?.items.some(i => i.is === "open")], [6, false]);
  y.data.文件指纹 = "cd34cd34cd34cd34cd34";
  eq("another document behind the card: nothing of the old look counts", y.now(), {});
})();

// ── nothing to compare with
await (async () => {
  const x = setup();
  setDocTexts({ full: async () => null } as unknown as DocTexts);
  void x.rv.start(0, CARD); await x.wait();
  ok("the document cannot be read: said so, nothing asked", x.sent.length === 0 && (x.now().error ?? "").includes("没有可以对照的材料"), x.now());
})();
setDocTexts(null); useVaultStorage(null);
