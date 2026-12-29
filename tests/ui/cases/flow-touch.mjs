// Flowcharts by finger on a phone and a tablet (user 12-23): a tap picks a box, the buttons stand in the bar above the
// keyboard (or at the bottom), a picked box can be dragged, any other turns the page as ever.
// variants: zh en dark
import { start } from "../kit.mjs";
import { touchScreen } from "../touch.mjs";
const kit = await start("plugin", { width: 390, height: 780, isMobile: true, hasTouch: true });
const { sleep, eq, ok, EN, finish, open } = kit;
const flow = "flowchart TD\n  A[倒入热水] --> B[每分钟记温度]\n  B --> C[画出曲线]\n  B -->|顺便| D[记下室温]";
const more = "\n\n" + "多写几行，好让这一页能翻动。\n\n".repeat(30);
const doc = "# 冷却实验\n\n先把热水倒进杯子，再按时间记下温度。\n\n```mermaid\n" + flow + "\n```" + more;
const W = EN ? { words: "Edit", gone: "Remove", tidy: "Tidy", ask: "✦ Ask AI", drag: "Drag it", two: "2 picked", leave: "Leave it", done: "✓ Done", no: "No", yes: "✓ Use it" }
  : { words: "改字", gone: "删除", tidy: "排回去", ask: "✦ 让 AI 改", drag: "可以拖动", two: "已选 2 个", leave: "不改了", done: "✓ 好", no: "不要", yes: "✓ 用它" };

/** What the checks share on one screen. */
function on(k, S) {
  const { page, L, cdp } = k, to = (type, pts) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  const boxes = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll(".cm-lang-mermaid .pele-node")].map(g => { const r = g.querySelector("rect").getBoundingClientRect(); return [g.dataset.id, [r.x + r.width / 2, r.y + r.height / 2, r.width, r.height].map(Math.round)]; })));
  const tap = async (id, dx = 0, dy = 0) => { const b = (await boxes())[id]; await page.touchscreen.tap(b[0] + dx, b[1] + dy); await sleep(200); };
  const drag = async (id, dx, dy, { hold, shot } = {}) => {
    const b = (await boxes())[id]; await to("touchStart", [[b[0], b[1]]]);
    for (let i = 1; i <= 8; i++) { await to("touchMove", [[b[0] + dx * i / 8, b[1] + dy * i / 8]]); await sleep(16); }
    if (shot) await page.shot(shot);
    if (!hold) { await to("touchEnd", []); await sleep(350); }
  };
  return { ...S, to, boxes, tapBox: tap, drag, picked: () => page.evaluate(() => [...document.querySelectorAll(".tl-flow-picked")].map(e => e.textContent)), scrolled: () => page.evaluate(() => document.querySelector(".cm-scroller").scrollTop), set: async d => { await L("aiOn"); await L("drawTables", true); await L("set", d); await sleep(200); await page.evaluate(() => { document.activeElement?.blur(); document.querySelector(".cm-scroller").scrollTop = 0; }); await sleep(150); } };
}

// ── a phone, nothing being typed
{
  const { page, L } = kit, S = on(kit, await touchScreen(kit, { w: 390, h: 780, keys: 320 }));
  await S.set(doc);
  await S.tapBox("B");
  eq("a tap picks the box: the code stays shut, no keyboard comes up", [await S.picked(), await L("openedCode"), await S.focused() === "note"], [["每分钟记温度"], false, false]);
  eq("its buttons stand in the bar, none over the note", [await S.bar(), await S.count(".tl-selbar")], [[W.drag, W.words, W.gone, W.ask], 0]);
  const b = await S.rect(".tl-bar"); ok("the bar is at the bottom, on the screen", b.b <= 780 && b.b > 750 && b.l >= 0 && b.r <= 390, b); await page.shot("1-picked");
  await S.tapBox("C"); eq("another tap: two", [(await S.picked()).length, (await S.bar())], [2, [W.two, W.gone, W.ask]]); await page.shot("2-two");
  await S.tapBox("C"); eq("tapped again: let go of", await S.picked(), ["每分钟记温度"]);
  const c0 = (await S.boxes()).C; await S.tapBox("C", 0, c0[3] / 2 + 8); eq("a tap that just misses a box means it", (await S.picked()).length, 2);
  const svg = await S.rect(".cm-lang-mermaid svg"); await page.touchscreen.tap(svg.l + 6, svg.t + 6); await sleep(200);
  eq("beside the boxes: they are let go of, the code stays shut", [await S.picked(), await S.bar(), await L("openedCode")], [[], null, false]);
  await page.touchscreen.tap(svg.l + 6, svg.t + 6); await sleep(200); eq("…and with nothing picked it is Obsidian's own tap", await L("openedCode"), true);

  await S.set(doc);
  await S.drag("B", 10, -160);
  ok("a finger on a box nobody picked turns the page", await S.scrolled() > 60 && await L("doc") === doc, await S.scrolled());
  eq("…and picks nothing", await S.picked(), []);
  await page.evaluate(() => { document.querySelector(".cm-scroller").scrollTop = 0; }); await sleep(100);
  await S.tapBox("D"); const b0 = await S.boxes(); await S.drag("D", -20, 90, { shot: "3-drag" });
  const code = await L("doc");
  ok("a picked box goes with the finger, the page stands still; one line in the code", await S.scrolled() === 0 && /%% lantern-places: D -?\d+,\d+\n/.test(code) && code.replace(/\n +%% lantern-places[^\n]*/, "") === doc, code.slice(0, 260));
  ok("it stands where you let go", (await S.boxes()).D[1] - b0.D[1] > 50, [b0, await S.boxes()]);
  eq("still picked: drag on, or put it back", [await S.picked(), (await S.bar()).slice(-4)], [["记下室温"], [W.words, W.gone, W.tidy, W.ask]]); await page.shot("4-dropped");
  const fits = await page.evaluate(() => [...document.querySelectorAll(".tl-bar-b")].every(e => { const r = e.getBoundingClientRect(); return r.left >= 8 && r.right <= innerWidth - 8 && e.scrollWidth <= e.clientWidth + 1; })); ok("four buttons fit a phone", fits);
  await S.tap(".tl-bar-b", W.tidy); await sleep(150); eq("back: the code is as it was", await L("doc"), doc);

  // a second finger, a call: as before
  await S.tapBox("C"); await S.drag("C", -30, 50, { hold: true }); const at = (await S.boxes()).C; await S.to("touchStart", [[at[0], at[1]], [40, 300]]); await S.to("touchMove", [[at[0], at[1] + 5], [40, 310]]); await S.to("touchEnd", []); await sleep(200);
  eq("a second finger: the box goes back, nothing is written", [await L("doc"), (await S.boxes()).C], [doc, b0.C]);
  await S.set(doc); await S.tapBox("C"); await S.drag("C", -30, 50, { hold: true }); await S.to("touchCancel", []); await sleep(150);
  eq("a call comes in: the same", await L("doc"), doc);

  // the words of a box
  await S.set("前面的话。\n\n".repeat(3) + doc); await S.tapBox("C"); await S.tap(".tl-bar-b", W.words); await sleep(400);
  const inp = await S.rect(".tl-flow-input"), box = (await S.boxes()).C, bar = await S.rect(".tl-bar");
  eq("改字: a line over the box, the keyboard is up, the bar has its two buttons", [await S.focused(), await S.bar()], ["tl-flow-input", ["", W.leave, W.done]]);
  ok("both over the keyboard, the line on its box", inp.b < bar.t && bar.b <= 460 && Math.abs((inp.t + inp.b) / 2 - box[1]) < 3 && inp.l >= 0 && inp.r <= 390, [inp, box, bar]);
  eq("an iPhone's own ✕ covers none of it", await S.underX(), []);
  await S.type("画一条曲线"); await page.shot("5-words"); await S.tap(".tl-bar-b", W.done); await sleep(200);
  ok("✓: only those words changed", (await L("doc")).endsWith(doc.replace("画出曲线", "画一条曲线")) && await S.count(".tl-flow-input") === 0 && await S.bar() === null);
  await S.tapBox("C"); await S.tap(".tl-bar-b", W.words); await S.type("不要这个"); await S.tap(".tl-bar-b", W.leave); await sleep(150);
  ok("不改了: nothing changed", (await L("doc")).includes("画一条曲线") && !(await L("doc")).includes("不要这个"));

  // ✦ on two boxes: the request on the keyboard, AI's chart shown before it goes in
  await S.set(doc); await S.tapBox("B"); await S.tapBox("C"); await S.tap(".tl-bar-b", W.ask); await sleep(300);
  eq("✦: the request on the keyboard, the two boxes still marked", [await S.focused(), await S.count(".tl-comp"), (await S.picked()).length, await S.bar()], ["tl-askbox-input", 1, 2, null]);
  await S.type("中间加一步校验"); await page.shot("6-ask"); eq("the ✕ covers none of it", await S.underX(), []); await S.tap(".tl-comp-go"); await sleep(250);
  const sent = (await L("sentAll")).at(-1) ?? ""; ok("sent: only the picked boxes may change", sent.includes("picked only the boxes with the ids B, C"));
  await L("ok", "中间加一步校验", "```mermaid\n" + flow.replace("B --> C[画出曲线]", "B --> N[和第二支温度计核对]\n  N --> C[画出曲线]") + "\n```"); await sleep(400); await page.shot("7-ready");
  eq("ready: the new chart in its place, the bar offers to use it", [await S.count(".tl-tr g.pele-node"), await L("doc"), await S.bar()], [5, doc, ["", EN ? "Close" : "先收起", EN ? "Discuss" : "展开聊", EN ? "✓ Use it" : "✓ 用它"]]);
  await S.tap(".tl-bar-b", EN ? "Use it" : "用它"); await sleep(400);
  ok("✓: it is in the note", (await L("doc")).includes("N[和第二支温度计核对]") && await S.bar() === null);
}

// ── a tablet, lying: the same, by finger; and by a mouse as on a computer
{
  const k = await open("plugin", { width: 1100, height: 780, isMobile: true, hasTouch: true }), { page, L } = k;
  k.cdp = await page.createCDPSession(); k.sleep = sleep;
  const S = on(k, await touchScreen(k, { w: 1100, h: 780, keys: 340, tablet: true }));
  await S.set(doc); await S.tapBox("D"); eq("a tablet: picked, the same bar", [await S.picked(), await S.bar()], [["记下室温"], [W.drag, W.words, W.gone, W.ask]]);
  const b0 = await S.boxes(); await S.drag("D", 170, b0.B[1] - b0.D[1], { shot: "9-tablet-drag" });
  ok("dragged beside another box: on one line with it", (await S.boxes()).D[1] === (await S.boxes()).B[1] && /lantern-places: D/.test(await L("doc")), await S.boxes()); await page.shot("10-tablet");
  await S.set(doc); const m = (await S.boxes()).C; await page.mouse.move(m[0], m[1]); await page.mouse.down(); await page.mouse.move(m[0] - 80, m[1] + 40, { steps: 5 }); await page.mouse.up(); await sleep(250);
  ok("a mouse on a tablet: drags at once, as on a computer", /lantern-places: C/.test(await L("doc")));
}
await finish();
