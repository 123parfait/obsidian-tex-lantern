// 0.5.5 灯笺 ⑫ · a sketch by AI: seen first, kept as a picture file, its words changed by a double click; a broken one is
// never offered. Also AI's change of a progress chart as a whole.
// variants: zh en dark phone
import { start } from "../kit.mjs";
const { page, L, sleep, eq, ok, EN, finish } = await start("plugin", { width: 860, height: 760 });
const press = async (k, ms = 150) => { await page.keyboard.press(k); await sleep(ms); };
const label = (y, t) => `<circle cx="330" cy="${y}" r="4" fill="#7c3aed"/><line x1="330" y1="${y}" x2="430" y2="${y}" stroke="#7c3aed" stroke-width="2"/><text x="440" y="${y + 6}" font-size="18">${t}</text>`;
const cup = (extra = "") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360"${extra}><script>window.__ran = 1</script>
<rect x="230" y="20" width="140" height="34" rx="6" fill="#ddd6ee" stroke="#444" stroke-width="2"/>

<path d="M220 60 V320 Q220 340 240 340 H360 Q380 340 380 320 V60 Z" fill="#c9cad6" stroke="#444" stroke-width="2"/>
<rect x="250" y="100" width="100" height="215" fill="#bfe0f5"/><image href="https://example.com/x.png" width="10" height="10"/>
${label(36, "杯盖 & 垫圈")}${label(130, "真空夹层")}${label(200, "外壁 2 mm")}${label(270, "热水")}</svg>`;
const q = "画一个保温杯的剖面图，标出每一层", doc = "# 冷却实验\n\n保温杯的构造：\n\n下一段。", pos = doc.indexOf("构造：") + 3;
await L("drawTables", true); await L("drawings"); await L("set", doc); await sleep(120);
const ask = async (at, text, answer) => { const n = (await L("sentAll")).length; await L("ask", at, text, false); await sleep(60); await page.evaluate(([i, a]) => window.lab.okAt(i, a), [n, answer]); await sleep(300); };

await ask(pos, q, "```svg\n<svg viewBox=\"0 0 100 100\"><rect width=\"10\"\n```");
await L("cur", pos); await sleep(150);
const words = () => page.evaluate(() => document.querySelector(".cm-content").textContent);
ok("broken: said so, nothing offered", (await words()).includes(EN ? "cannot be drawn" : "画不出来"), await words());
await page.shot("1-broken");
const n = (await L("sentAll")).length; await press("Tab");
eq("Tab asks again", (await L("sentAll")).length, n + 1);
await page.evaluate(([i, a]) => window.lab.okAt(i, a), [n, "```svg\n" + cup(' onload="window.__ran = 2"') + "\n```"]); await sleep(300);
await L("cur", pos); await sleep(150);
const drawn = () => page.evaluate(() => document.querySelectorAll(".tl-tr img.tl-drawing").length), under = async () => (await L("q", ".tl-tr .tl-ans-line")).join("");
ok("ready: drawn at its place, no code; under it the keys and what to look at", !(await words()).includes("<svg") && (await under()).includes(EN ? "may be wrong" : "可能不准") && (await under()).includes("2 mm"), await under());
eq("nothing written", [await page.evaluate(() => document.querySelectorAll(".tl-tr img.tl-drawing").length), await L("doc"), (await L("files")).length], [1, doc, 0]);
await page.shot("2-seen");
await press("Escape", 200);
eq("Esc: nothing written, it still waits", [await L("doc"), (await L("files")).length, await drawn()], [doc, 0, 0]);
await L("cur", 0); await L("cur", pos); await sleep(150);
await L("drawings", true); await press("Tab", 300);
eq("the file cannot be written: said, the note as it was, still there to take", [await L("doc"), (await L("notices")).length > 0, await drawn()], [doc, true, 1]);
await L("drawings"); await press("Enter", 400);
const [[name, svg]] = await L("files"), put = await L("doc");
eq("again: a picture file, its link as a paragraph of its own", put, doc.replace("构造：", `构造：\n\n![[${name}]]\n\n${EN ? "〔unverified〕 no source found for 2 mm in this drawing" : "〔待查〕 图里的 2 mm 没有找到出处"}`));
ok("named after what was asked", /^TeX Lantern\/(?:示意图|Drawings)\/保温杯的剖面图\.svg$/.test(name), name);
ok("only shapes and words are in it", !/script|onload|<image|https:\/\/example/.test(svg) && svg.includes("杯盖 &amp; 垫圈") && svg.includes("data-lantern"), svg.slice(0, 400));
ok("a number found nowhere: the picture stays whole", svg.includes("2 mm"), svg.slice(-500));
eq("nothing ran", await page.evaluate(() => window.__ran), undefined);
await page.keyboard.down("Control"); await press("z"); await page.keyboard.up("Control"); eq("one Ctrl+Z", await L("doc"), doc);
await page.keyboard.down("Control"); await press("y"); await page.keyboard.up("Control"); eq("and again", await L("doc"), put);

// its words
await L("cur", put.length); await sleep(200);
const place = () => page.evaluate(() => { const r = document.querySelector(".image-embed img").getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; });
let img = await place();
const at = (x, y) => [img[0] + x / 640 * img[2], img[1] + y / 360 * img[3]];
await page.mouse.click(...at(480, 130), { count: 2 }); await sleep(350);
eq("double click on a name: a line with it", await page.evaluate(() => document.querySelector(".tl-flow-input")?.value), "真空夹层");
await page.shot("3-typing");
await page.keyboard.type("真空层"); await press("Enter", 300);
const all = await L("files"), next = all.at(-1), changed = put.replace(name, next[0]);
eq("a new picture with only that name changed, the old one as it was", [all.length, next[0] !== name, next[1] === svg.replace("真空夹层", "真空层"), all[0][1] === svg], [2, true, true, true]);
eq("the link in the note goes to it", await L("doc"), changed);
const shown = () => page.evaluate(() => decodeURIComponent(document.querySelector(".image-embed img").src).includes("真空夹层"));
await L("cur", 0); const key = async k => { await page.keyboard.down("Control"); await press(k); await page.keyboard.up("Control"); };
await key("z"); eq("Ctrl+Z: the old picture is back", [await L("doc"), await shown()], [put, true]);
await key("y"); eq("Ctrl+Y: the new one", [await L("doc"), await shown()], [changed, false]);
await L("drawings", true); await sleep(200); img = await place(); await page.mouse.click(...at(480, 130), { count: 2 }); await sleep(350); await page.keyboard.type("别的"); await press("Enter", 300);
eq("the new file cannot be written: the note as it was", [await L("doc"), (await L("files")).length], [changed, 2]); await L("drawings");
await page.shot("4-changed");
await page.mouse.click(...at(120, 300), { count: 2 }); await sleep(350);
eq("beside the names: nothing", await L("q", ".tl-flow-input"), []);

// a progress chart changed as a whole
const plan = "```mermaid\ngantt\n  dateFormat YYYY-MM-DD\n  查资料 :a, 2027-03-01, 2027-03-15\n  写初稿 :b, 2027-03-15, 2027-04-01\n```", note = "# 计划\n\n" + plan + "\n\n完";
await L("set", note); await sleep(150);
const from = note.indexOf("```"), to = from + plan.length, m = (await L("sentAll")).length;
await L("rewrite", from, to, "再加一个月改稿"); await sleep(100);
ok("asked for the whole block", (await L("sentAll"))[m].includes("of the same kind"));
const more = plan.replace("\n```", "\n  改稿 :c, 2027-04-01, 2027-05-01\n```");
await page.evaluate(([i, a]) => window.lab.okAt(i, a), [m, more]); await sleep(300);
await L("cur", to); await sleep(300);
eq("the new chart is drawn, not its code word by word", [await L("doc") === note, await page.evaluate(() => document.querySelectorAll(".tl-tr .pele-task").length)], [true, 3]);
await page.shot("5-plan");
await press("Tab", 300);
eq("Tab: in once", await L("doc"), note.replace(plan, more));
await finish();
