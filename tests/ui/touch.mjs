// What the cases for phones and tablets share: a screen with Obsidian's toolbar and an on-screen keyboard that comes
// with the focus and goes with it (its height told the way Obsidian tells it), and taps like a finger's.
export async function touchScreen({ page, sleep, cdp }, { w, h, keys, tablet = false, iphone = !tablet, scale = 1 }) {
  await page.setViewport({ width: w, height: h, isMobile: true, hasTouch: true, deviceScaleFactor: scale });
  await page.addStyleTag({ content: `body{overflow:hidden} #ed{width:100%!important;height:${h}px!important;margin:0!important;border:none!important;border-radius:0!important} #ed .cm-content{padding:${tablet ? "40px 48px" : "64px 24px"} 40px!important;font-size:18px!important}
    .fake-keys{position:fixed;left:0;right:0;bottom:0;height:var(--keyboard-height,0px);background:#d9dbe2;z-index:64} .fake-x{position:fixed;right:8px;bottom:calc(var(--keyboard-height,0px) + 8px);width:44px;height:44px;border-radius:50%;background:rgba(200,200,210,.8);display:flex;align-items:center;justify-content:center;font-size:20px;color:#000;z-index:999} .mobile-toolbar{position:fixed;left:0;right:0;bottom:var(--keyboard-height,0px);height:44px;background:#eceaf1;z-index:60}` });
  await page.evaluate((keys, tablet, iphone) => {
    document.body.classList.add(tablet ? "is-tablet" : "is-phone", ...(iphone ? ["has-native-chrome"] : []));
    // An iPhone's own round ✕ (it closes the keyboard) floats over the page while the keyboard is up
    const x = iphone ? document.body.createDiv({ cls: "fake-x", text: "✕" }) : null;
    document.body.createDiv({ cls: "fake-keys" });
    const bar = document.body.createDiv({ cls: "mobile-toolbar" }), root = document.documentElement;
    window.__real = false; window.__hides = 0;
    const look = () => {
      const a = document.activeElement, on = !window.__real && (a?.tagName === "TEXTAREA" || a?.tagName === "INPUT" || !!a?.isContentEditable), was = root.style.getPropertyValue("--keyboard-height");
      const now = on ? keys + "px" : "0px";
      bar.style.display = a?.closest(".cm-content") ? "" : "none";
      if (x) x.style.display = on ? "" : "none";
      if (now === was) return;
      if (!on && was && was !== "0px") window.__hides++;
      root.style.setProperty("--keyboard-height", now);
      window.dispatchEvent(new Event(on ? "keyboardDidShow" : "keyboardDidHide"));
    };
    for (const n of ["focusin", "focusout"]) document.addEventListener(n, () => requestAnimationFrame(look));
    look();
  }, keys, tablet, iphone);
  const rect = sel => page.evaluate(sel => { const r = document.querySelector(sel)?.getBoundingClientRect(); return r && { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; }, sel);
  return {
    rect,
    type: async s => { await cdp.send("Input.insertText", { text: s }); await sleep(500); },
    /** A finger on the first element that has this text (or the element itself). */
    tap: async (sel, text) => {
      const at = await page.evaluate((sel, text) => { const el = [...document.querySelectorAll(sel)].find(e => text === undefined || e.textContent.includes(text)); if (!el) return null; const r = el.getClientRects()[0] ?? el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, sel, text);
      if (!at) throw new Error(`not there: ${sel} ${text ?? ""}`);
      await page.touchscreen.tap(...at); await sleep(150);
    },
    bar: () => page.evaluate(() => { const b = document.querySelector(".tl-bar"); return b && [b.querySelector(".tl-bar-words").textContent, ...[...b.querySelectorAll(".tl-bar-b")].map(x => x.textContent)]; }),
    /** What of ours an iPhone's ✕ would cover: buttons and words (none = it has its corner to itself). */
    underX: () => page.evaluate(() => {
      const x = document.querySelector(".fake-x")?.getBoundingClientRect();
      return x?.height ? [...document.querySelectorAll(".tl-over-keys :is([role=button], [role=radio], button, textarea, .tl-talk-input, .tl-askbox-input, .tl-bar-words, .tl-comp-ref)")].filter(e => { const r = e.getBoundingClientRect(); return r.height && r.right > x.left && r.left < x.right && r.bottom > x.top && r.top < x.bottom; }).map(e => e.className) : ["no ✕"];
    }),
    hides: () => page.evaluate(() => window.__hides),
    focused: () => page.evaluate(() => document.activeElement?.closest(".cm-content") ? "note" : document.activeElement?.className.split(" ")[0] || document.activeElement?.tagName),
    count: sel => page.evaluate(sel => document.querySelectorAll(sel).length, sel),
  };
}
