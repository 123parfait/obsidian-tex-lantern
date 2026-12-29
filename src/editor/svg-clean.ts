// A drawing AI wrote as SVG, made safe and whole before anything shows it (0.5.5 灯笺 ⑫): only shapes and words stay,
// nothing that runs or loads anything. It is shown as a picture, never put into the page as it is.

const NS = "http://www.w3.org/2000/svg", MARK = "data-lantern", MOST = 200_000;
const SHAPES = ["path", "rect", "circle", "ellipse", "line", "polyline", "polygon"];
const KEEP = new Set([...SHAPES, "svg", "g", "defs", "text", "tspan", "marker", "linearGradient", "radialGradient", "stop", "clipPath", "mask", "pattern", "title", "desc", "use", "symbol"]);
/** Anything a value may point to must be inside the drawing itself. */
const unsafe = (v: string) => /javascript:|data:|@import|expression\(|https?:|\\/i.test(v) || /url\(\s*(?!['"]?#)/i.test(v);

function scrub(el: Element) {
  for (const c of Array.from(el.childNodes)) if (c.nodeType !== 1 && c.nodeType !== 3) c.remove(); // comments, instructions
  for (const c of Array.from(el.children)) { if (c.namespaceURI !== NS || !KEEP.has(c.localName)) c.remove(); else scrub(c); }
  for (const a of Array.from(el.attributes)) {
    const name = a.name.toLowerCase(), link = name === "href" || name.endsWith(":href");
    if (name === "xmlns") continue;
    if (name.startsWith("on") || name.startsWith("xmlns") || (link ? !a.value.trim().startsWith("#") : unsafe(a.value))) el.removeAttributeNode(a);
  }
}

function parse(code: string): SVGSVGElement | null {
  let xml = code.trim().replace(/^<\?xml[^>]*>\s*/i, "").replace(/<!DOCTYPE[^>[]*(?:\[[\s\S]*?\])?>/gi, "").replace(/&nbsp;/g, " ").replace(/&(?!#\d+;|#x[\da-f]+;|(?:amp|lt|gt|quot|apos);)/gi, "&amp;");
  const head = /<svg\b[^>]*>/i.exec(xml)?.[0];
  if (!head || xml.length > MOST) return null;
  if (!/\sxmlns\s*=/.test(head)) xml = xml.replace(/<svg\b/i, `<svg xmlns="${NS}"`);
  if (/xlink:/.test(xml) && !/xmlns:xlink/.test(xml)) xml = xml.replace(/<svg\b/i, '<svg xmlns:xlink="http://www.w3.org/1999/xlink"');
  const doc = new DOMParser().parseFromString(xml, "image/svg+xml"), el = doc.documentElement;
  return doc.querySelector("parsererror") || el.localName !== "svg" || el.namespaceURI !== NS ? null : el as unknown as SVGSVGElement;
}

/** The drawing as it is kept and shown; null = it cannot be drawn (broken code, no size, nothing in it). */
export function cleanSvg(code: string): string | null {
  const el = parse(code);
  if (!el) return null;
  scrub(el);
  const size = (n: string) => { const v = /^\s*([\d.]+)(?:px)?\s*$/.exec(el.getAttribute(n) ?? "")?.[1]; return v ? +v : NaN; };
  const box = (el.getAttribute("viewBox") ?? "").trim().split(/[\s,]+/).map(Number), own = box.length === 4 && box.every(Number.isFinite);
  const [x, y, w, h] = own ? box : [0, 0, size("width"), size("height")];
  if (!(w > 0 && h > 0 && w < 20000 && h < 20000) || !el.querySelector(SHAPES.join(","))) return null;
  el.setAttribute("viewBox", [x, y, w, h].join(" ")); el.setAttribute("width", String(w)); el.setAttribute("height", String(h));
  el.removeAttribute("style"); el.removeAttribute("class"); el.removeAttribute("preserveAspectRatio");
  if (!el.getAttribute("font-family")) el.setAttribute("font-family", "system-ui, sans-serif");
  if (!el.hasAttribute(MARK)) {
    // Its own white paper: readable on a dark note, and in a printed one
    const paper = el.ownerDocument.createElementNS(NS, "rect");
    for (const [k, v] of Object.entries({ x, y, width: w, height: h, fill: "#ffffff" })) paper.setAttribute(k, String(v));
    el.insertBefore(paper, el.firstChild);
    el.setAttribute(MARK, "1");
  }
  return new XMLSerializer().serializeToString(el);
}

export const isOurs = (svg: string) => new RegExp(`<svg\\b[^>]*\\b${MARK}=`).test(svg.slice(0, 2000));

/** Shown as a picture: in a picture nothing can run and nothing is loaded. */
export function drawSvg(el: HTMLElement, clean: string) {
  el.createEl("img", { cls: "tl-drawing", attr: { src: "data:image/svg+xml;charset=utf-8," + encodeURIComponent(clean), alt: "" } });
}

/** The words of a drawing, each at its place: <text> without parts, or the <tspan>s of one. */
export const labelsOf = (svg: Element): Element[] => Array.from(svg.querySelectorAll("text, tspan")).filter(e => !e.querySelector("tspan") && !!e.textContent?.trim());
export const treeOf = parse;
/** The same drawing with label `i` saying `words`; null = that label no longer says `old`. */
export function setSvgLabel(svg: string, i: number, old: string, words: string): string | null {
  const el = parse(svg), at = el && labelsOf(el)[i];
  if (!el || !at || at.textContent !== old) return null;
  at.textContent = words;
  return new XMLSerializer().serializeToString(el);
}
