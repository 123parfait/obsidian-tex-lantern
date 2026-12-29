// Draws the boxes of a flowchart where you put them (core/flow-place.ts), on the drawing Obsidian made: the box moves,
// the lines at it are drawn anew, the picture grows when it needs to. Knows the drawing of Pele (Obsidian 1.15 on); on
// another drawer's nothing is moved, the chart then stands as it would by itself.
import { type Box, type Places, pathOf, routeOf } from "../core/flow-place";
import type { Flow } from "../core/flow";

const NODES = ".pele-nodes > g[data-id]", KEPT = "data-tl-was";
const num = (s: string) => (s.match(/-?\d+(?:\.\d+)?(?:e-?\d+)?/g) ?? []).map(Number);

export const canMove = (svg: Element) => svg.matches(".pele-flowchart") && !!svg.querySelector(NODES);
export const boxOf = (svg: Element, id: string) => Array.from(svg.querySelectorAll<SVGGElement>(NODES)).find(g => g.getAttribute("data-id") === id) ?? null;

/** An attribute as it was drawn, kept the first time it is changed. */
function was(el: Element, name: string): string {
  const key = `${KEPT}-${name}`, own = el.getAttribute(name) ?? "";
  if (!el.hasAttribute(key)) el.setAttribute(key, own);
  return el.getAttribute(key) ?? own;
}
const set = (el: Element, name: string, value: string) => { was(el, name); el.setAttribute(name, value); };

/** Where a box or a frame stands by itself: its middle and its size. */
function standing(g: SVGGElement): Box {
  const shape = g.querySelector<SVGGraphicsElement>("rect,circle,ellipse,polygon,path") ?? g, b = shape.getBBox(), [x = 0, y = 0] = num(was(g, "transform"));
  return { x: x + b.x + b.width / 2, y: y + b.y + b.height / 2, w: b.width, h: b.height };
}

/** Puts the boxes at `places` (all others where they were drawn). `grow` = the picture may change its size. */
export function moveBoxes(svg: SVGSVGElement, flow: Flow, places: Places, grow = true) {
  if (!canMove(svg)) return;
  const at = new Map<string, Box>(), moved = new Set<string>();
  svg.querySelectorAll<SVGGElement>(".pele-clusters > g[data-id]").forEach(g => at.set(g.getAttribute("data-id") ?? "", standing(g)));
  svg.querySelectorAll<SVGGElement>(NODES).forEach(g => {
    const id = g.getAttribute("data-id") ?? "", b = standing(g), [dx, dy] = places[id] ?? [0, 0], [x = 0, y = 0] = num(was(g, "transform"));
    if (dx || dy) moved.add(id);
    set(g, "transform", `translate(${x + dx},${y + dy})`);
    at.set(id, { ...b, x: b.x + dx, y: b.y + dy });
  });
  const labels = Array.from(svg.querySelectorAll<SVGGElement>(".pele-edge-label")), seen = new Set<string>();
  svg.querySelectorAll<SVGGElement>(".pele-edge").forEach(g => {
    const id = g.getAttribute("data-id") ?? "", e = flow.edges.find(x => id.startsWith(`L_${x.from}_${x.to}_`) && /^\d+$/.test(id.slice(`L_${x.from}_${x.to}_`.length)));
    const label = labels.find(l => l.getAttribute("data-id") === id && !seen.has(id));
    seen.add(id);
    line(g, label ?? null, e && (moved.has(e.from) || moved.has(e.to)) ? { a: at.get(e.from), b: at.get(e.to), by: e.from === e.to ? places[e.from] : undefined } : null);
  });
  // the light rims that part crossing lines belong to the old lines
  svg.querySelectorAll<SVGGElement>(".pele-casings").forEach(c => c.classList.toggle("tl-flow-off", moved.size > 0));
  if (grow) room(svg, [...at.values()], moved.size > 0);
}

const unit = (x: number, y: number): [number, number] => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };

/** One line with its arrow heads and its words; `to` null = as it was drawn. */
function line(g: SVGGElement, label: SVGGElement | null, to: { a?: Box; b?: Box; by?: [number, number] } | null) {
  const path = g.querySelector("path:not(.pele-marker)"), heads = Array.from(g.querySelectorAll(".pele-marker"));
  if (!path) return;
  const d = was(path, "d"), p = num(d), n = p.length;
  if (!to || to.by || !to.a || !to.b || n < 4) { // as drawn, or a line from a box to itself: it goes along
    const put = to?.by ? `translate(${to.by[0]},${to.by[1]})` : "";
    set(path, "d", d); for (const el of [path, ...heads, ...(label ? [label] : [])]) set(el, "transform", put || was(el, "transform"));
    return;
  }
  const S: [number, number] = [p[0], p[1]], E: [number, number] = [p[n - 2], p[n - 1]];
  // the ways the ends pointed: from the nearest point of the path that is not the end itself
  let i = 2, j = n - 4;
  while (i < n - 2 && p[i] === S[0] && p[i + 1] === S[1]) i += 2;
  while (j > 0 && p[j] === E[0] && p[j + 1] === E[1]) j -= 2;
  const sd = unit(S[0] - p[i], S[1] - p[i + 1]), ed = unit(E[0] - p[j], E[1] - p[j + 1]), r = routeOf(to.a, to.b);
  let trimS = 0, trimT = 0;
  for (const h of heads) {
    const c = h.matches("circle") ? [Number(h.getAttribute("cx")), Number(h.getAttribute("cy"))] : num(h.getAttribute("d") ?? "");
    const start = Math.hypot(c[0] - S[0], c[1] - S[1]) < Math.hypot(c[0] - E[0], c[1] - E[1]);
    const trim = h.matches("circle") ? 8 : /z\s*$/i.test(h.getAttribute("d") ?? "") ? 7 : 4;
    const [from, dir] = start ? [S, sd] : [E, ed], [tip, now] = start ? [r.s, [-r.sd[0], -r.sd[1]]] : [r.t, r.td];
    const turn = ((Math.atan2(now[1], now[0]) - Math.atan2(dir[1], dir[0])) * 180) / Math.PI;
    set(h, "transform", `translate(${tip[0]},${tip[1]}) rotate(${Math.round(turn * 100) / 100}) translate(${-(from[0] + dir[0] * trim)},${-(from[1] + dir[1] * trim)})`);
    if (start) trimS = trim; else trimT = trim;
  }
  set(path, "transform", "");
  set(path, "d", pathOf(r, trimS, trimT));
  if (label) { const b = standing(label); set(label, "transform", `translate(${(r.s[0] + r.t[0]) / 2 - b.x},${(r.s[1] + r.t[1]) / 2 - b.y})`); }
}

/** Pele sets the picture back to the size it drew whenever the room around it changes, also by our own change: the boxes
 *  outside of that would be cut off (real Obsidian, 12-25). Set back to exactly that, it gets ours again; zooming in is
 *  another part of the picture and stays Pele's. */
const held = new WeakMap<Element, string>();
function hold(svg: SVGSVGElement) {
  const known = held.has(svg);
  held.set(svg, svg.getAttribute("viewBox") ?? "");
  if (known || typeof MutationObserver === "undefined") return;
  new MutationObserver(() => {
    const own = held.get(svg);
    if (own && svg.getAttribute("viewBox") !== own && svg.getAttribute("viewBox") === was(svg, "viewBox")) svg.setAttribute("viewBox", own);
  }).observe(svg, { attributes: true, attributeFilter: ["viewBox"] });
}

/** The picture is as big as its boxes need. */
function room(svg: SVGSVGElement, all: Box[], any: boolean) {
  const [x, y, w, h] = num(was(svg, "viewBox")), pad = 8;
  const l = any ? Math.min(x, ...all.map(b => b.x - b.w / 2 - pad)) : x, t = any ? Math.min(y, ...all.map(b => b.y - b.h / 2 - pad)) : y;
  const r = any ? Math.max(x + w, ...all.map(b => b.x + b.w / 2 + pad)) : x + w, b = any ? Math.max(y + h, ...all.map(o => o.y + o.h / 2 + pad)) : y + h;
  set(svg, "viewBox", `${l} ${t} ${r - l} ${b - t}`);
  hold(svg);
  if (was(svg, "width")) set(svg, "width", String(r - l));
  if (was(svg, "height")) set(svg, "height", String(b - t));
}

/** Close to another box's middle line, or to where it would stand by itself: right onto it. */
export function snapped(svg: Element, id: string, by: [number, number]): [number, number] {
  const me = boxOf(svg, id), NEAR = 7;
  if (!me) return by;
  const own = standing(me), others = Array.from(svg.querySelectorAll<SVGGElement>(NODES)).filter(g => g !== me).map(g => { const [x, y] = num(g.getAttribute("transform") ?? ""), [x0, y0] = num(was(g, "transform")), b = standing(g); return [b.x + x - x0, b.y + y - y0]; });
  const near = (v: number, k: 0 | 1) => [0, ...others.map(o => o[k] - (k ? own.y : own.x))].filter(c => Math.abs(c - v) <= NEAR).sort((a, b) => Math.abs(a - v) - Math.abs(b - v))[0] ?? v;
  return [near(by[0], 0), near(by[1], 1)];
}
