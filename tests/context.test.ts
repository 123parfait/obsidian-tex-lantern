// 0.5.1: what goes along with a request. The note's title, the headings the request stands under and its tags by
// default; the folder and other properties only when turned on; places where AI is off send nothing; and before
// sending, one line says what goes along. Neutral made-up content only.
import { EditorState } from "@codemirror/state";
import { eq } from "./harness";
import { setup, tick } from "./task-kit";
import { ABOUT_DEFAULTS, aboutNote, aboutText, headingsAt } from "../src/context/identity";
import { aiOffFor, folderRule, readRules } from "../src/context/privacy";
import { askPrompt, deepPrompt } from "../src/context/prompts";
import { migrateSettings } from "../src/settings/settings";

const doc = (text: string) => EditorState.create({ doc: text }).doc;

// The note's identity
{
  const text = "---\ntags: [会议, 周记]\nauthor: 某人\n---\n# 周会\n\n## 议程\n\n```\n# 不是标题\n```\n\n;;请求\n\n## 别的\n#尾部标签";
  const d = doc(text), at = text.indexOf(";;");
  const a = aboutNote("工作/记录.md", d, at, ABOUT_DEFAULTS);
  eq("about: title, headings (code skipped), tags from the properties and the text", [a.title, a.headings, a.tags], ["记录", ["周会", "议程"], ["会议", "周记", "尾部标签"]]);
  eq("about: folder and other properties stay home by default", [a.folder, a.props], ["", []]);
  const all = aboutNote("工作/记录.md", d, at, { ...ABOUT_DEFAULTS, folder: true, props: true });
  eq("about: folder and other properties when turned on", [all.folder, all.props], ["工作", [["author", "某人"]]]);
  eq("about: nothing on → nothing said", aboutText(aboutNote("x.md", d, at, { title: false, headings: false, tags: false, folder: false, props: false })), "");
  const t = aboutText(a);
  eq("about: said in one line", [t.includes('title "记录"'), t.includes('"周会" › "议程"'), t.includes("#会议"), t.includes("工作")], [true, true, true, false]);
  eq("about: a heading of the same level ends the one before", headingsAt(doc("# A\n## B\n## C\n### D\nx"), 20), ["A", "C", "D"]);
  eq("about: no headings above", headingsAt(doc("text\n;;x"), 6), []);
  const list = aboutNote("n.md", doc("---\ntags:\n  - 一\n  - '二'\n---\ntext"), 30, ABOUT_DEFAULTS);
  eq("about: tags as a list", list.tags, ["一", "二"]);
  eq("about: numbers and headings are not tags", aboutNote("n.md", doc("# 标题\n第 #1 名 #ok"), 0, ABOUT_DEFAULTS).tags, ["ok"]);
}

// Places where AI is off
{
  const rules = readRules("  日记/ \n# 我的说明\n\n私人/*.md\n**/草稿*\n/项目/计划.md");
  eq("off: rules read clean", rules, ["日记/", "私人/*.md", "**/草稿*", "项目/计划.md"]);
  const off = (p: string) => aiOffFor(p, rules);
  eq("off: a folder and everything in it", [off("日记/a.md"), off("日记/2026/b.md"), off("日记本/a.md")], [true, true, false]);
  eq("off: * stays in one folder", [off("私人/a.md"), off("私人/sub/a.md"), off("私人/a.txt")], [true, false, false]);
  eq("off: ** goes across folders", [off("草稿.md"), off("x/y/草稿一.md"), off("x/定稿.md")], [true, true, false]);
  eq("off: one note", [off("项目/计划.md"), off("项目/别的.md")], [true, false]);
  eq("off: no rules, nothing off", aiOffFor("a.md", []), false);
  eq("off: the current folder as a rule", [folderRule("工作/周会/记录.md"), folderRule("顶层.md")], ["工作/周会/", ""]);
}

// Prompt rules: honest about what was not sent
{
  const p = askPrompt("写一段", "", false, []), d = deepPrompt("分析", "前", "后", false, []);
  eq("rules: subject from the note, what is missing named apart, nothing claimed about pictures", [p, d].map(x => [/from the note, where one was sent/.test(x), /<missing>/.test(x) && !/value\?/.test(x), /never say you saw a picture/.test(x)]), [[true, true, true], [true, true, true]]);
}

// Settings: what goes along is kept, broken values fall back
{
  const s = migrateSettings({ version: 5, aiContext: { title: false, folder: "yes" }, aiOffPaths: ["日记/", 3, " "] });
  eq("settings: AI context read back, odd values fall back", [s.aiContext, s.aiOffPaths], [{ ...ABOUT_DEFAULTS, title: false }, ["日记/"]]);
  eq("settings: defaults", [migrateSettings({}).aiContext, migrateSettings({}).aiOffPaths], [ABOUT_DEFAULTS, []]);
}

await (async () => {
  // Before sending: one line says what goes along; then it really goes along
  {
    const { sent, editor, s } = setup();
    const e = editor("---\ntags: [会议]\n---\n# 周会\n## 议程\n\n", undefined, "工作/记录.md");
    e.type(";;写一句开场白");
    eq("line: what goes along, said before sending", [e.ghost?.id, e.ghost?.sends], ["ask", "会带上：📄 记录 › 周会 › 议程 · 🏷 #会议"]);
    e.tab();
    const p = sent[0].prompt;
    eq("line: and it is what is sent", [p.includes('title "记录"'), p.includes('"周会" › "议程"'), p.includes("#会议"), p.includes("工作")], [true, true, true, false]);
    sent[0].ok("大家好。"); await tick();
    e.tab();
    e.type("\n;;英文版");
    eq("line: right below an answer it says the discussion goes on", e.ghost?.sends?.startsWith("↳ 接着上面的讨论（已有 1 轮）"), true);
    s.aiContext.folder = true;
    e.tab();
    eq("line: the folder goes along once turned on", sent[1].prompt.includes('in the folder "工作"'), true);
  }
  // AI off here: said instead, nothing is sent, local suggestions still work
  {
    const { tasks, sent, editor, s } = setup();
    s.aiOffPaths = ["私人/"];
    const e = editor("", 0, "私人/想法.md");
    e.type(";;写一句开场白");
    eq("off: the ;; line says AI is off here", [e.ghost?.id, /关掉了 AI/.test(e.ghost?.hint ?? "")], ["ask-off-here", true]);
    eq("off: Tab sends nothing (and does not indent)", [e.tab(), sent.length], [true, 0]);
    eq("off: sending by hand is refused too", tasks.send(e.view, 0, "写一句开场白"), null);
    const local = editor("", 0, "私人/想法.md");
    local.type(";;三阶单位矩阵");
    eq("off: what is done locally still comes", local.ghost?.insert.includes("bmatrix") ?? false, true);
    const other = editor("", 0, "公开/a.md");
    other.type(";;写一句开场白");
    eq("off: elsewhere AI works as before", other.ghost?.id, "ask");
  }
})();
{
  // 0.5.1 acceptance: a first heading that repeats the file name is not said twice
  const note = "# 阅读速度实验\n\n## 第二轮结果\n\n正文\n";
  const lines = EditorState.create({ doc: note }).doc;
  eq("identity: the title is not repeated by the first heading", [aboutNote("阅读速度实验.md", lines, note.length, ABOUT_DEFAULTS).headings, aboutNote("别的名字.md", lines, note.length, ABOUT_DEFAULTS).headings], [["第二轮结果"], ["阅读速度实验", "第二轮结果"]]);
}
