// The cards there are, wherever they lie and whichever language they were made in: no document gets a second one.
import { type App, TFile } from "obsidian";
import { eq } from "./harness";
import { Papers } from "../src/services/papers";

const file = (path: string) => Object.assign(new TFile(), { path, name: path.split("/").pop(), basename: path.split("/").pop()!.replace(/\.md$/, ""), extension: "md", stat: { ctime: 1, mtime: 1, size: 1 }, parent: { path: path.split("/").slice(0, -1).join("/"), isRoot: () => !path.includes("/") } });
const link = (id: string) => `[Lids](obsidian://tex-lantern-source?id=${id}&name=a.pdf)`, A = "a".repeat(20), B = "b".repeat(20);
const data: Record<string, Record<string, unknown>> = {
  "TeX Lantern/资料/杯盖.md": { "论文": link(A), "文件指纹": A, "核心结论": "x", DOI: "[10.1234/a](https://doi.org/10.1234/a)" },
  "Chapter 2/Walls.md": { Paper: link(B), "File fingerprint": B, "Main result": "y", tags: ["保温/杯壁", "重要"], DOI: "[10.1234/b](https://doi.org/10.1234/b)" },
  "日记.md": { tags: "x" },
};
const files = Object.keys(data).map(file);
const app = { vault: { getMarkdownFiles: () => files, getAbstractFileByPath: (p: string) => files.find(f => f.path === p) ?? null }, metadataCache: { getFileCache: (f: TFile) => ({ frontmatter: data[f.path] }), getFirstLinkpathDest: () => null } } as unknown as App;
const p = new Papers({ app, settings: () => ({ paperFolder: "", aiOffPaths: [] }), ask: () => Promise.resolve(""), mayAsk: () => true });

eq("both cards are known, also the moved one in the other language", [p.known(A, "/x/a.pdf")?.card.file.path, p.known(B, "/x/b.pdf")?.card.file.path, p.known("c".repeat(20), "/x/c.pdf")], ["TeX Lantern/资料/杯盖.md", "Chapter 2/Walls.md", null]);
eq("…as the same document, not as a card of yours", [p.known(A, "")?.is, p.known(B, "")?.is], ["same", "same"]);
eq("the same work by its DOI, in both", p.works().map(w => w.doi), ["10.1234/a", "10.1234/b"]);
eq("topics of both; a mark of your own is none", p.topics(), ["保温/杯壁"]);
{
  const q = new Papers({ app, settings: () => ({ paperFolder: "", aiOffPaths: ["Chapter 2"] }), ask: () => Promise.resolve(""), mayAsk: () => true });
  eq("none of a folder AI is off in", q.topics(), []);
}
