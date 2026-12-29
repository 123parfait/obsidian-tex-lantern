if (!/phone=1/.test(location.search)) (globalThis as any).process = { platform: "win32", env: {} };
// Obsidian's DOM helpers, for a page outside Obsidian
const P = HTMLElement.prototype as any;
function make(tag: string, o?: any, parent?: HTMLElement) {
  const el = document.createElement(tag);
  if (typeof o === "string") el.className = o;
  else if (o) { if (o.cls) el.className = o.cls; if (o.text !== undefined) el.textContent = o.text; if (o.attr) for (const k in o.attr) el.setAttribute(k, o.attr[k]); }
  parent?.appendChild(el);
  return el;
}
P.createDiv = function (o?: any) { return make("div", o, this); };
P.createSpan = function (o?: any) { return make("span", o, this); };
P.createEl = function (t: string, o?: any) { return make(t, o, this); };
P.setText = function (t: string) { this.textContent = t; };
P.appendText = function (t: string) { this.appendChild(document.createTextNode(t)); };
P.addClass = function (...c: string[]) { this.classList.add(...c); };
P.removeClass = function (...c: string[]) { this.classList.remove(...c); };
P.hasClass = function (c: string) { return this.classList.contains(c); };
P.empty = function () { this.innerHTML = ""; };
(window as any).createDiv = (o?: any) => make("div", o);
(window as any).createSpan = (o?: any) => make("span", o);
(window as any).activeDocument = document;
(window as any).activeWindow = window;
P.toggleClass = function (c: string, on: boolean) { this.classList.toggle(c, on); };
P.setCssProps = function (p: Record<string, string>) { for (const k in p) this.style.setProperty(k, p[k]); };
(window as any).createEl = (t: string, o?: any) => make(t, o);
P.hide = function () { this.style.display = "none"; };
P.setAttr = function (k: string, v: any) { if (v === null) this.removeAttribute(k); else this.setAttribute(k, String(v)); };
P.getAttr = function (k: string) { return this.getAttribute(k); };
P.show = function () { this.style.display = ""; };
P.toggle = function (on: boolean) { this.style.display = on ? "" : "none"; };
P.instanceOf = function (c: any) { return this instanceof c; };
P.isShown = function () { return this.style.display !== "none"; };
P.setCssStyles = function (s: Record<string, string>) { Object.assign(this.style, s); };
P.onClickEvent = function (cb: any) { this.addEventListener("click", cb); };
(window as any).sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
(window as any).createFragment = (cb?: (f: DocumentFragment) => void) => { const f = document.createDocumentFragment(); cb?.(f); return f; };
