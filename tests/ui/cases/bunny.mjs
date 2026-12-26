// The bunny of a discussion: what it does while AI thinks, writes and answers, that it fades, and that motion can be off.
import { start } from "../kit.mjs";
const { page, eq, finish } = await start("bunny", { width: 1600, height: 900 });
const says = async () => { await page.waitForFunction(() => document.getElementById("log").textContent.length > 0, { timeout: 20000 }); return Object.fromEntries((await page.evaluate(() => document.getElementById("log").textContent)).split("\n").filter(l => /^[a-zA-Z ]+: /.test(l)).map(l => l.split(": "))); };
const moving = await says();
eq("moving: waits, stands, glows, stands, sleeps", [moving.thinking, moving.writing, moving["answer back"], moving["after glow"], moving.rest], ["wait still=false", "stand", "glow", "stand", "sleep"]);
eq("closing the box: it fades, then it is gone", [moving.closed, moving["fade gone"]], ["fade=1 pets in boxes=0", "0"]);
eq("copying while AI writes: only the note", moving["copy while AI writes"], "only the note = true, answer in it = false");
await page.goto(page.url() + "?still=1");
const still = await says();
eq("reduced motion: a still picture, nothing moves or fades", [still.thinking, still.writing, still.closed], ["none still=true", "none", "fade=0 pets in boxes=0"]);
await finish();
