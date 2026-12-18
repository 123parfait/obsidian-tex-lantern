// 0.5.1: pictures with a deep request (";;;" only), what AI read in them, and AI asking back before it answers.
// Which pictures go (the three nearest stored in the vault, above first), the choice on the line before sending,
// the request bodies of each kind of AI, a model that cannot see pictures (said before, or found out by a refusal),
// "<seen>" kept apart from the answer and used again in later rounds, and a question back that is never put into
// the note. Neutral made-up content only.
import { eq } from "./harness";
import { setup, tick } from "./task-kit";
import { embedsIn, hideSeen, imageSize, picturesNear, picturesText, pictureTokens, splitSeen, MAX_IMAGES } from "../src/context/images";
import { askedBack, withEarlier } from "../src/context/prompts";
import { anthropicBody } from "../src/ai/providers/anthropic-wire";
import { bodyFor, PLAIN } from "../src/ai/providers/openai-services";
import { httpError, refusedPictures } from "../src/ai/providers/openai-read";
import { imageFiles } from "../src/ai/cli/codex-server";
import { claudeLine } from "../src/ai/cli/process";
import type { AskImage } from "../src/ai/provider";
import { picturesLine } from "../src/services/send-line";
import { countsFor, toBase64, visionKey } from "../src/services/image-load";
import { TEST_PICTURE, visionCheck } from "../src/services/vision-check";
import { TaskPictures } from "../src/services/task-pictures";
import { talkStatus } from "../src/editor/talk-block";
import { bubbleText } from "../src/editor/ready-bubble";
import { defaults } from "../src/settings/settings";
const DEFAULT_SETTINGS = defaults();
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";

const text = (s: string) => ({ length: s.length, sliceString: (a: number, b?: number) => s.slice(a, b) });

// Which pictures are written in a note
{
  const note = "![[fig one.png]] 文字 ![[b.JPG|300]] ![说明](img/c.webp) ![x](https://example.com/d.png) ![[notes.pdf]] ![[e.gif]] ![t](<pic two.jpeg> \"title\") [[f.png]]";
  const e = embedsIn(note);
  eq("embeds: both ways of writing a picture, size and title left off", e.map(x => x.link), ["fig one.png", "b.JPG", "img/c.webp", "https://example.com/d.png", "e.gif", "pic two.jpeg"]);
  eq("embeds: kinds, and a web address is not local", e.map(x => [x.kind, x.local]), [["png", true], ["jpeg", true], ["webp", true], ["png", false], ["other", true], ["jpeg", true]]);
  eq("embeds: a link that is not shown as a picture, and a file that is no picture, do not count", e.some(x => x.link === "f.png" || x.link === "notes.pdf"), false);
  eq("embeds: where each stands", [e[0].at, note.slice(e[1].at, e[1].at + 4)], [0, "![[b"]);
}
{
  const doc = "![[far.png]]\n" + "字".repeat(7000) + "\n![[a.png]]\n段落\n![[b.png]]\n![x](https://example.com/web.png)\n![[c.gif]]\n\n;;;这几张图说明什么\n\n![[below.jpg]]\n![[below2.webp]]";
  const at = doc.indexOf(";;;"), to = at + ";;;这几张图说明什么".length;
  const near = picturesNear(text(doc), at, to);
  eq("near: the nearest above first, then below; at most three", [near.send.map(x => x.link), MAX_IMAGES], [["b.png", "a.png", "below.jpg"], 3]);
  eq("near: a web address, another format and the fourth are named as not sent; one far away is not looked at", near.skip.map(x => x.link).sort(), ["below2.webp", "c.gif", "https://example.com/web.png"]);
  eq("near: no pictures → nothing", picturesNear(text("文字\n;;;问题"), 3, 8), { send: [], skip: [] });
}

// What the prompt says about them
{
  const t = picturesText(["img/a.png", "b.jpg"], ["c.gif"], []);
  eq("prompt: says how many are attached, in which order, and asks for what was read apart from the answer", [t.includes("2 pictures"), t.includes("a.png, b.jpg"), t.includes("<seen>"), t.includes("Read:"), t.includes("Inferred:"), t.includes("[?]")], [true, true, true, true, true, true]);
  eq("prompt: the folder of a picture is not sent, only its name", t.includes("img/"), false);
  eq("prompt: what is near but not sent is named, not to be guessed", [t.includes("not sent: c.gif"), t.includes("Do not guess")], [true, true]);
  const blind = picturesText([], [], ["a.png", "b.png"]);
  eq("prompt: a model that cannot see → only told how many there are", [blind.includes("2 pictures"), blind.includes("cannot see pictures"), blind.includes("<seen>")], [true, true, false]);
  eq("prompt: no pictures → nothing said", picturesText([], [], []), "");
}

// What comes back: what was read in the pictures is apart from the answer
{
  eq("seen: split off the answer", splitSeen("<seen>\nRead: 轴 0–10\nInferred: 上升\n</seen>\n\n结论是上升。"), { seen: "Read: 轴 0–10\nInferred: 上升", answer: "结论是上升。" });
  eq("seen: none → all answer", splitSeen("只是答案"), { seen: "", answer: "只是答案" });
  eq("seen: only at the start (a later mention is the answer's own)", splitSeen("答案里提到 <seen> 标记").seen, "");
  eq("seen: not shown while it is written", [hideSeen("<seen>Read: 读到一半"), hideSeen("<seen>Read: a</seen>\n答案开"), hideSeen("普通答案")], ["", "答案开", "普通答案"]);
  eq("ask back: a reply that is one question", [askedBack("<ask>是哪一场会议？</ask>"), askedBack("  <ask>没有闭合也算"), askedBack("答案里有 <ask>x</ask>"), askedBack("<ask> </ask>")], ["是哪一场会议？", "没有闭合也算", null, null]);
  const p = withEarlier("笔记\nRequest: 再短一点", [{ request: "写结论", answer: "是哪一组数据？", taken: false, asked: true }, { request: "第二组", answer: "结论甲", taken: false }], "Read: 表头 A B");
  eq("earlier: a question back and its reply read as such; what was read in the pictures goes along, before the request", [p.includes("You asked back: 是哪一组数据？"), p.includes("Read: 表头 A B"), p.indexOf("Read: 表头") < p.indexOf("Request: 再短一点"), p.includes("not sent again")], [true, true, true, true]);
}

// What a picture costs, and its size read from the file
{
  eq("tokens: Claude counts width × height / 750", pictureTokens(1000, 750, "claude"), 1000);
  eq("tokens: a large picture is counted as it is sent (long side 1568)", pictureTokens(3136, 1568, "claude"), Math.ceil((1568 * 784) / 750));
  eq("tokens: OpenAI counts tiles", [pictureTokens(512, 512, "openai"), pictureTokens(1024, 1024, "openai")], [255, 765]);
  eq("tokens: another service → not known", [pictureTokens(800, 600, null), pictureTokens(0, 0, "claude")], [null, null]);
  const png = Uint8Array.from(atob(TEST_PICTURE.data), c => c.charCodeAt(0));
  eq("size: PNG", imageSize(png), [32, 32]);
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 2, 0xff, 0xc0, 0, 11, 8, 0x01, 0x2c, 0x02, 0x58, 3, 0, 0, 0]);
  eq("size: JPEG (the frame header after other parts)", imageSize(jpeg), [600, 300]);
  const webp = new Uint8Array(30); webp.set([..."RIFF"].map(c => c.charCodeAt(0)), 0); webp.set([..."WEBPVP8X"].map(c => c.charCodeAt(0)), 8); webp.set([0x1f, 3, 0], 24); webp.set([0x57, 2, 0], 27);
  eq("size: WebP", imageSize(webp), [800, 600]);
  eq("size: something else → not known", [imageSize(new Uint8Array([1, 2, 3])), imageSize(new TextEncoder().encode("GIF89a.............................."))], [null, null]);
  eq("base64: bytes as text", toBase64(new Uint8Array([104, 105]).buffer), "aGk=");
}

// How each kind of AI gets them
{
  const images: AskImage[] = [{ name: "a.png", mime: "image/png", data: "QUJD" }, { name: "b.jpg", mime: "image/jpeg", data: "REVG" }];
  const o = bodyFor(PLAIN, { model: "m", prompt: "问题", effort: "high", images }) as { messages: { content: unknown }[] };
  eq("web service: the words, then each picture as a data address", o.messages[1].content, [{ type: "text", text: "问题" }, { type: "image_url", image_url: { url: "data:image/png;base64,QUJD" } }, { type: "image_url", image_url: { url: "data:image/jpeg;base64,REVG" } }]);
  eq("web service: no pictures → plain words as before", (bodyFor(PLAIN, { model: "m", prompt: "问题" }) as { messages: { content: unknown }[] }).messages[1].content, "问题");
  const a = anthropicBody({ model: "m", prompt: "问题", effort: "high", images }) as { messages: { content: unknown }[] };
  eq("Claude's own API: pictures first, then the words", a.messages[0].content, [{ type: "image", source: { type: "base64", media_type: "image/png", data: "QUJD" } }, { type: "image", source: { type: "base64", media_type: "image/jpeg", data: "REVG" } }, { type: "text", text: "问题" }]);
  eq("Claude's own API: no pictures → plain words", (anthropicBody({ model: "m", prompt: "问题" }) as { messages: { content: unknown }[] }).messages[0].content, "问题");
  const line = JSON.parse(claudeLine("问题", images)) as { type: string; message: { role: string; content: { type: string }[] } };
  eq("Claude Code: one line, pictures first, then the words", [line.type, line.message.role, line.message.content.map(c => c.type)], ["user", "user", ["image", "image", "text"]]);
  eq("Claude Code: no pictures → the words only", (JSON.parse(claudeLine("问题")) as typeof line).message.content, [{ type: "text", text: "问题" }]);
  // A program that reads files: the file itself when there is one, else a copy written for this request and removed after
  const g = globalThis as unknown as { window?: { require?: unknown } }, had = g.window;
  g.window = { ...(had ?? {}), require: createRequire(import.meta.url) };
  const files = imageFiles([{ ...images[0], path: "/vault/a.png" }, images[1]]);
  eq("program: the file itself, and a copy for one without a file", [files.paths[0], files.paths.length, existsSync(files.paths[1]), readFileSync(files.paths[1]).toString()], ["/vault/a.png", 2, true, "DEF"]);
  files.done();
  eq("program: the copy is removed after", existsSync(files.paths[1]), false);
  g.window = had;
  eq("refusal: the service says the model takes no pictures", [
    refusedPictures(400, JSON.stringify({ error: { message: "This model does not support image input.", type: "invalid_request_error" } })),
    refusedPictures(400, JSON.stringify({ error: { message: "unknown variant `image_url`, expected `text`" } })),
    refusedPictures(422, JSON.stringify({ error: { message: "该模型不支持图片输入" } })),
    refusedPictures(200, JSON.stringify({ error: { message: "Invalid content type. image_url is only supported by certain models.", code: "invalid_value" } }))], [true, true, true, true]);
  eq("refusal: another failure is not taken for one", [
    refusedPictures(400, JSON.stringify({ error: { message: "max_tokens is too large" } })),
    refusedPictures(401, JSON.stringify({ error: { message: "invalid api key for vision model" } })),
    refusedPictures(500, "image service unavailable, not supported"),
    refusedPictures(200, JSON.stringify({ choices: [{ message: { content: "The image shows an unsupported format" } }] }))], [false, false, false, false]);
  eq("refusal: a request without pictures keeps its own error", httpError(400, JSON.stringify({ error: { message: "This model does not support image input." } })).message.startsWith("HTTP 400"), true);
}

// The words on the line, and which AI an answer about pictures is for
{
  eq("line: three choices the first time, each naming the other key", [picturesLine(2, "once", null).includes("仅这次带图"), picturesLine(2, "always", null).includes("发送并记住"), picturesLine(2, "none", null).includes("这次不带图"), picturesLine(2, "once", null).includes("图片用量较高")], [true, true, true, true]);
  eq("line: tokens only where the service says how it counts", [picturesLine(1, "set-always", 1568).includes("约 1.6k tokens"), picturesLine(1, "set-always", 640).includes("约 640 tokens"), picturesLine(1, "none", 640).includes("tokens")], [true, true, false]);
  eq("line: an AI that cannot see", picturesLine(3, "blind", null), "🖼 这个 AI 看不了图，只告诉它附近有 3 张");
  const s = { ...DEFAULT_SETTINGS };
  eq("vision: kept per AI and model (the deep one)", [visionKey({ ...s, aiBackend: "claude", aiModel: "haiku", aiModelDeep: "opus" }), visionKey({ ...s, aiBackend: "codex", aiModel: "", aiModelDeep: null }),
    visionKey({ ...s, aiBackend: "openai", aiBaseUrl: "https://api.deepseek.com/v1/", aiModel: "m1", aiModelDeep: null })], ["claude|opus", "codex|", "openai|https://api.deepseek.com/v1|m1"]);
  eq("vision: who says how pictures are counted", [countsFor({ aiBackend: "claude", aiBaseUrl: "" }), countsFor({ aiBackend: "codex", aiBaseUrl: "" }), countsFor({ aiBackend: "openai", aiBaseUrl: "https://api.openai.com/v1" }),
    countsFor({ aiBackend: "openai", aiBaseUrl: "https://api.anthropic.com/v1" }), countsFor({ aiBackend: "openai", aiBaseUrl: "https://api.deepseek.com" })], ["claude", "openai", "openai", "claude", null]);
}

await (async () => {
  // The button "Check: can it see pictures"
  {
    const run = async (answer: string | Error) => {
      const s = { ...DEFAULT_SETTINGS, aiVision: {} as Record<string, boolean> }, said: string[] = [], hows: { images?: AskImage[] }[] = [];
      const r = await visionCheck({ settings: s, key: () => "k", save() {}, ask: async (_p, how) => { hows.push(how); if (answer instanceof Error) throw answer; return answer; } }, l => said.push(l));
      return [r, s.aiVision.k, said.length, hows[0]?.images?.[0]?.name];
    };
    eq("check: it names the colour → it can see", await run("Red."), [true, true, 1, "check.png"]);
    eq("check: it got no picture → it cannot", await run("none"), [false, false, 1, "check.png"]);
    eq("check: it refuses pictures → it cannot", await run(new Error("NO_IMAGES")), [false, false, 1, "check.png"]);
    eq("check: the request itself failed → nothing learned", await run(new Error("NO_NETWORK")), [null, undefined, 1, "check.png"]);
  }

  // The pictures of one request, on their own
  {
    const s = { ...DEFAULT_SETTINGS, aiImages: "ask" as "ask" | "always" | "never" };
    let sees: boolean | undefined, saved = 0, refused = 0;
    const pics = new TaskPictures({ settings: () => s, saveSoon: () => { saved++; }, seesPictures: () => sees, cannotSee: () => { refused++; sees = false; },
      loadPictures: async (_n, e) => e.filter(x => !x.link.includes("missing")).map(x => ({ name: x.link, mime: "image/png", data: "AAAA" })) });
    const doc = text("![[a.png]]\n![[missing.png]]\n![[c.gif]]\n;;;问题"), at = doc.sliceString(0).indexOf(";;;"), to = doc.length;
    eq("plan: nothing chosen and the setting asks → not sent, only named", pics.plan(doc, at, to), { send: [], skip: picturesNear(doc, at, to).send.concat(picturesNear(doc, at, to).skip), blind: false });
    eq("plan: no pictures near → nothing", pics.plan(text(";;;问题"), 0, 5, "once"), null);
    const plan = pics.plan(doc, at, to, "once");
    eq("plan: chosen for this time → they go; the setting stays", [plan?.send.map(x => x.link), plan?.skip.map(x => x.link), s.aiImages, saved], [["missing.png", "a.png"], ["c.gif"], "ask", 0]);
    pics.start(1, "n.md", plan);
    const calls: [string, number][] = [];
    const out = await pics.run(1, 0, "笔记\nRequest: 问题", async (p, im) => { calls.push([p, im?.length ?? 0]); return "好"; });
    eq("run: the readable picture goes; the unreadable one is named as not sent", [out, calls[0][1], calls[0][0].includes("1 picture from the note"), calls[0][0].includes("not sent: missing.png, c.gif"), calls[0][0].indexOf("attached") < calls[0][0].indexOf("Request: 问题")], ["好", 1, true, true, true]);
    await pics.run(1, 0, "p", async (p, im) => { calls.push([p, im?.length ?? 0]); return "好"; });
    eq("run: done → nothing kept for it", calls[2 - 1], ["p", 0]);
    // A refusal: once more without them, and remembered
    pics.start(2, "n.md", pics.plan(doc, at, to, "always"));
    eq("plan: 'send and remember' changes the setting", [s.aiImages, saved], ["always", 1]);
    const tries: [boolean, number][] = [];
    const again = await pics.run(2, 0, "笔记\nRequest: 问题", async (p, im) => { tries.push([p.includes("cannot see pictures"), im?.length ?? 0]); if (im?.length) throw new Error("NO_IMAGES"); return "没有图也答了"; });
    eq("refused: sent again without pictures, told how many there are; remembered", [again, tries, refused, sees], ["没有图也答了", [[false, 1], [true, 0]], 1, false]);
    const p3 = pics.plan(doc, at, to);
    eq("plan: an AI known not to see → not loaded, only named", [p3?.blind, p3?.send.length], [true, 2]);
    pics.start(3, "n.md", p3);
    const blind: [boolean, number][] = [];
    await pics.run(3, 0, "笔记\nRequest: 问题", async (p, im) => { blind.push([p.includes("2 pictures near the request that could not be sent"), im?.length ?? 0]); return "x"; });
    eq("run: blind → no pictures, the prompt says so", blind, [[true, 0]]);
    // Another failure is not a refusal; the pictures go again when it is tried again
    sees = undefined;
    pics.start(4, "n.md", pics.plan(doc, at, to));
    let n = 0;
    const fail = await pics.run(4, 0, "p", async () => { n++; throw new Error("timeout"); }).catch((e: Error) => e.message);
    const retry: number[] = [];
    await pics.run(4, 0, "p", async (_p, im) => { retry.push(im?.length ?? 0); return "x"; });
    eq("failed for another reason: not sent twice by itself; a retry gets the pictures again", [fail, n, retry, refused], ["timeout", 1, [1], 1]);
    // A later round of the same request: no pictures again (what was read in them goes along instead)
    pics.start(5, "n.md", pics.plan(doc, at, to));
    const later: number[] = [];
    await pics.run(5, 1, "p", async (_p, im) => { later.push(im?.length ?? 0); return "x"; });
    eq("a change on the answer: pictures are not sent again", later, [0]);
    s.aiImages = "never";
    eq("plan: the setting says never → only named", pics.plan(doc, at, to)?.send, []);
  }

  // In the editor: the choice on the line, what is sent, what is kept
  {
    const { tasks, sent, editor, s, pic, failures } = setup();
    const doc = "# 实验记录\n\n![[图一.png]]\n\n![[图二.jpg]]\n\n", e = editor(doc);
    e.type(";;;这两张图说明了什么");
    eq("line: pictures near a ;;; request are said before anything goes", [e.ghost?.id, e.ghost?.pics, e.ghost?.sends?.includes("🖼 附近 2 张图：仅这次带图")], ["ask-deep", "once", true]);
    e.keydown("Alt-]");
    eq("line: the other key shows the next choice", [e.ghost?.pics, e.ghost?.sends?.includes("发送并记住")], ["always", true]);
    e.keydown("Alt-]");
    eq("line: and the third", [e.ghost?.pics, e.ghost?.sends?.includes("这次不带图")], ["none", true]);
    e.keydown("Alt-[");
    e.keydown("Alt-[");
    e.tab(); await tick(); await tick();
    eq("send: this time only → both pictures go with it, nearest first; the setting stays", [sent.length, sent[0]?.how.images?.map(i => i.name), s.aiImages, pic.loads], [1, ["图二.jpg", "图一.png"], "ask", [["图二.jpg", "图一.png"]]]);
    eq("send: the prompt says what is attached", [sent[0].prompt.includes("2 pictures from the note near the request are attached, in this order: 图二.jpg, 图一.png"), sent[0].prompt.includes("<seen>")], [true, true]);
    sent[0].ok("<seen>\nRead: 图一纵轴 0–100\nInferred: 两组差别不大[?]\n</seen>\n两张图说明两组结果接近。"); await tick();
    const t = tasks.board.list()[0];
    eq("answer: what was read is kept apart, the answer is only the answer", [t.versions, tasks.talks.seenIn(t.talk), tasks.desk.view(t.talk).seen.startsWith("Read: 图一")], [["两张图说明两组结果接近。"], "Read: 图一纵轴 0–100\nInferred: 两组差别不大[?]", true]);
    eq("answer: Tab would put in only the answer", e.answer, "两张图说明两组结果接近。");
    e.type(";;再短一点"); e.tab(); await tick(); await tick();
    eq("next round: pictures are not sent again; what was read in them goes along", [sent.length, sent[1]?.how.images, sent[1]?.prompt.includes("Read: 图一纵轴 0–100"), sent[1]?.prompt.includes("not sent again"), pic.loads.length], [2, undefined, true, true, 1]);
    sent[1].ok("两组接近。"); await tick();
    eq("next round: no failure was said", failures(), []);
  }
  {
    // "Not this time", and "send and remember"
    const { sent, editor, s, pic } = setup();
    const e = editor("![[图一.png]]\n\n");
    e.type(";;;这张图说明了什么");
    e.keydown("Alt-]"); e.keydown("Alt-]");
    e.tab(); await tick(); await tick();
    eq("not this time: nothing is read or sent, AI is told a picture is there", [sent[0]?.how.images, pic.loads.length, sent[0]?.prompt.includes("not sent: 图一.png"), s.aiImages], [undefined, 0, true, "ask"]);
    sent[0].ok("好"); await tick(); // one deep request at a time: the next starts when this one is back
    const e2 = editor("![[图一.png]]\n\n", undefined, "b.md");
    e2.type(";;;这张图说明了什么");
    e2.keydown("Alt-]");
    e2.tab(); await tick(); await tick();
    eq("send and remember: it goes, and the setting is 'always' from now on", [sent[1]?.how.images?.length, s.aiImages], [1, "always"]);
    sent[1].ok("好"); await tick();
    const e3 = editor("![[图一.png]]\n\n", undefined, "c.md");
    pic.tokens = 1200;
    e3.type(";;;再看这张图");
    eq("always: one line, no choice to make; tokens where they are known", [e3.ghost?.pics, e3.ghost?.sends?.includes("🖼 带上附近 1 张图 · 约 1.2k tokens")], [undefined, true]);
    e3.tab(); await tick(); await tick();
    eq("always: sent without asking", sent[2]?.how.images?.length, 1);
    sent[2].ok("好"); await tick();
    s.aiImages = "never";
    const e4 = editor("![[图一.png]]\n\n", undefined, "d.md");
    e4.type(";;;再看这张图");
    eq("never: said so", e4.ghost?.sends?.includes("张图不带"), true);
    e4.tab(); await tick(); await tick();
    eq("never: not sent", [sent[3]?.how.images, pic.loads.length], [undefined, 2]);
  }
  {
    // Only ";;;" takes pictures; a quick request never does, whatever the setting
    const { sent, editor, s, pic } = setup();
    s.aiImages = "always";
    const e = editor("![[图一.png]]\n\n");
    e.type(";;写一句图注");
    eq("quick: the line says nothing about pictures", [e.ghost?.id, e.ghost?.sends?.includes("🖼") ?? false], ["ask", false]);
    e.tab(); await tick(); await tick();
    eq("quick: no picture is read or sent", [sent[0]?.how.images, pic.loads.length, sent[0]?.prompt.includes("attached, in this order")], [undefined, 0, false]);
  }
  {
    // A model that cannot see: found out by its refusal, then known
    const { tasks, sent, editor, s, pic, failures } = setup();
    s.aiImages = "always";
    const e = editor("![[图一.png]]\n\n");
    e.type(";;;这张图说明了什么");
    e.tab(); await tick(); await tick();
    sent[0].no(new Error("NO_IMAGES")); await tick(); await tick();
    eq("refused: sent again at once without the picture, no failure said", [sent.length, sent[1]?.how.images, sent[1]?.prompt.includes("could not be sent (this model cannot see pictures): 图一.png"), failures(), pic.sees, tasks.board.list()[0].state], [2, undefined, true, [], false, "running"]);
    sent[1].ok("看不到图，只能按文字回答。"); await tick();
    eq("refused: its answer still comes", tasks.board.list()[0].versions, ["看不到图，只能按文字回答。"]);
    const e2 = editor("![[图一.png]]\n\n", undefined, "b.md");
    e2.type(";;;再看看");
    eq("known blind: said before sending", e2.ghost?.sends?.includes("这个 AI 看不了图，只告诉它附近有 1 张"), true);
    e2.tab(); await tick(); await tick();
    eq("known blind: nothing read, nothing sent", [sent[2]?.how.images, pic.loads.length], [undefined, 1]);
  }

  // AI asks back before answering
  {
    const { tasks, sent, editor } = setup();
    const e = editor("# 周报\n\n;;;帮我写给负责人的说明");
    tasks.send(e.view, e.doc.indexOf(";;;"), "帮我写给负责人的说明", true);
    e.fold();
    sent[0].ok("<ask>是要说明进度，还是要申请延期？</ask>"); await tick();
    const t = tasks.board.list()[0];
    eq("ask back: the question waits, it is no answer", [t.state, t.asked, t.versions], ["ready", "是要说明进度，还是要申请延期？", []]);
    eq("ask back: a folded ;;; says so in one line at the request, with nothing to take", [e.ghost?.id, e.ghost?.insert, e.ghost?.hint], ["task-fold", "", "AI 想先问你 · Tab 打开"]);
    const before = e.doc;
    e.tab();
    eq("ask back: Tab opens the box (the question is read there), puts nothing into the note, the task stays", [e.doc === before, tasks.board.size, e.ghost?.id], [true, 1, "task-box"]);
    const v = tasks.desk.view(t.talk);
    eq("ask back: the box and the bubble say AI is asking", [talkStatus(v), v.rounds.map(r => [r.asked, r.shown]), bubbleText([{ request: "帮我写给负责人的说明", side: "up", asks: true }])], ["AI 在问你", [[true, false]], "↑ 💬 帮我写给负责人的说明 AI 在问你"]);
    e.type(";;申请延期一周"); e.tab(); await tick(); await tick();
    eq("reply: the request goes again with the question and your reply", [sent.length, sent[1]?.prompt.includes("帮我写给负责人的说明"), sent[1]?.prompt.includes('"""是要说明进度，还是要申请延期？"""'), sent[1]?.prompt.includes("Their reply: 申请延期一周"), sent[1]?.how.kind], [2, true, true, true, "deep"]);
    eq("reply: the question is not sent twice", sent[1].prompt.split("是要说明进度，还是要申请延期？").length - 1, 1);
    sent[1].ok("负责人您好：因数据复核，申请延期一周。"); await tick();
    eq("reply: now the answer is there to take, in the box", [t.asked, t.versions, e.ghost?.id], ["", ["负责人您好：因数据复核，申请延期一周。"], "task-box"]);
    eq("reply: the discussion remembers both rounds", tasks.talks.get(t.talk)?.rounds.map(r => [r.request, !!r.asked]), [["帮我写给负责人的说明", true], ["申请延期一周", false]]);
  }
})();
