// What every browser case uses: opens one page of tests/ui/pages in a real Chrome and counts what holds.
//   const { page, L, eq, finish } = await start("plugin", { width: 900, height: 600 });
//   await L("set", "text")   calls window.lab.set("text") of that page
//   eq("what must hold", got, want); await finish();
// The variant (en, dark, phone) comes from run.mjs. An error in the page counts as a failure.
import { existsSync, mkdirSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import puppeteer from "puppeteer-core";

const OUT = join(fileURLToPath(new URL(".", import.meta.url)), ".out");
const flags = process.argv.slice(2);
const EN = flags.includes("en"), DARK = flags.includes("dark"), PHONE = flags.includes("phone");
const SHOTS = process.env.TL_SHOTS === "1"; // pictures to look at, in tests/ui/.out/shots

function chrome() {
  const known = [process.env.CHROME_PATH, "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"];
  const found = known.find(p => p && existsSync(p));
  if (!found) throw new Error("No Chrome found: set CHROME_PATH to its program file");
  return found;
}

/** 「＋ 带上」 on every note found (笔记范围 is 自动: nothing of another note goes along before that); the cursor stays in the question. */
export const giveFound = async page => {
  for (let i = 0; i < 9; i++) {
    const more = await page.evaluate(() => { const b = document.querySelector(".tl-found-chip.is-off"); for (const t of ["pointerdown", "mousedown", "mouseup", "click"]) b?.dispatchEvent(new MouseEvent(t, { bubbles: true, cancelable: true })); return !!b; });
    if (!more) return;
    await new Promise(r => setTimeout(r, 60));
  }
};

export async function start(name, view) {
  const browser = await puppeteer.launch({ executablePath: chrome(), headless: true, args: ["--no-sandbox", "--disable-gpu", "--allow-file-access-from-files"] });
  let pass = 0, fail = 0;
  const bad = (what, ...more) => { fail++; console.log("✗", what, ...more); };
  const eq = (what, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); if (g === w) { pass++; console.log("✓", what); } else bad(what, "\n   got ", g, "\n   want", w); };
  const ok = (what, holds, info) => { const more = info === undefined ? "" : JSON.stringify(info); if (holds) { pass++; console.log("✓", what, more); } else bad(what, more); };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const { scale = SHOTS ? 2 : 1, ...size } = typeof view === "function" ? view(PHONE) : view;
  const query = [EN && "en=1", DARK && "dark=1", PHONE && "phone=1", size.isMobile && "phone=1"].filter(Boolean).join("&");
  const url = pathToFileURL(join(OUT, name + ".html")).href + (query ? "?" + query : "");
  const run = [basename(process.argv[1], ".mjs"), EN && "en", DARK && "dark", PHONE && "phone"].filter(Boolean).join("-");

  /** Another page of its own (a second start of the plugin, with what the first one kept). */
  async function open() {
    const page = await browser.newPage();
    // A hand holds the button for a moment. Let go at once, a menu that opened on the press seemed to stay (user 12-29)
    const click = page.mouse.click.bind(page.mouse);
    page.mouse.click = (x, y, o = {}) => click(x, y, { delay: 60, ...o });
    await page.setViewport({ ...size, deviceScaleFactor: scale });
    // (the pages have no node modules: asking for one is refused there, as on a phone)
    page.on("pageerror", e => { if (!/no .* in a page/.test(e.message)) bad("error in the page: " + e.message); });
    page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) bad("error in the page: " + m.text()); });
    page.shot = async shot => { if (!SHOTS) return; mkdirSync(join(OUT, "shots", run), { recursive: true }); await page.screenshot({ path: join(OUT, "shots", run, shot + ".png"), captureBeyondViewport: false }); };
    const load = async () => { await page.goto(url); await page.waitForFunction(() => window.lab); await page.waitForFunction(() => window.lab.ready !== false); };
    await load();
    return { page, load, L: (f, ...a) => page.evaluate((f, a) => window.lab[f](...a), f, a) };
  }
  const first = await open();
  return {
    page: first.page, L: first.L, reload: first.load, shot: first.page.shot, cdp: await first.page.createCDPSession(), open, eq, ok, sleep, EN, DARK, PHONE,
    async finish() { await browser.close(); console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); },
  };
}
