// Boxes of a flowchart put somewhere by hand (0.5.5 灯笺 ⑧, user 12-23: 放在哪，就留在哪). Mermaid places the boxes itself
// and has no way to say where one stands, so it is kept in a comment line, which every drawer of Mermaid skips:
//   %% lantern-places: B 190,-96; D 0,40
// = how far each box stands from where it would be drawn. Without this plugin the chart is there, placed by itself.
import { readFlow } from "./flow";

export type Places = Record<string, [number, number]>;
const LINE = /^\s*%%\s*lantern-places:(.*)$/;

export function readPlaces(code: string): Places {
  const out: Places = {};
  for (const l of code.split("\n")) for (const m of (LINE.exec(l)?.[1] ?? "").matchAll(/([^\s;]+)\s+(-?\d+)\s*,\s*(-?\d+)/g)) out[m[1]] = [Number(m[2]), Number(m[3])];
  return out;
}

/** The code with these places (boxes that are gone, or stand where they would anyway, are left out). */
export function writePlaces(code: string, places: Places): string {
  const lines = code.split("\n").filter(l => !LINE.test(l)), nodes = readFlow(lines.join("\n"))?.nodes;
  const own = Object.entries(places).map(([id, [x, y]]) => [id, Math.round(x), Math.round(y)] as const).filter(([id, x, y]) => nodes?.has(id) && (x || y));
  const pad = /\n([ \t]+)\S/.exec(code)?.[1] ?? "";
  return own.length ? `${lines.join("\n").replace(/\s+$/, "")}\n${pad}%% lantern-places: ${own.map(([id, x, y]) => `${id} ${x},${y}`).join("; ")}` : lines.join("\n");
}

export interface Box { x: number; y: number; w: number; h: number }
export interface Route { /** Where the line leaves and arrives, and which way it points there. */ s: [number, number]; t: [number, number]; sd: [number, number]; td: [number, number] }

/** A line between two boxes (x, y = the middle): from the sides that face each other. */
export function routeOf(a: Box, b: Box): Route {
  const dx = b.x - a.x, dy = b.y - a.y, gapX = Math.abs(dx) - (a.w + b.w) / 2, gapY = Math.abs(dy) - (a.h + b.h) / 2;
  const sx = Math.sign(dx) || 1, sy = Math.sign(dy) || 1;
  return gapY >= 16 || gapY >= gapX
    ? { s: [a.x, a.y + (sy * a.h) / 2], t: [b.x, b.y - (sy * b.h) / 2], sd: [0, sy], td: [0, sy] }
    : { s: [a.x + (sx * a.w) / 2, a.y], t: [b.x - (sx * b.w) / 2, b.y], sd: [sx, 0], td: [sx, 0] };
}

/** That line as a path, with room left at its ends for the arrow heads. */
export function pathOf(r: Route, trimS: number, trimT: number): string {
  const n = (v: number) => String(Math.round(v * 100) / 100), at = (p: [number, number], d: [number, number], k: number) => [p[0] + d[0] * k, p[1] + d[1] * k] as [number, number];
  const s = at(r.s, r.sd, trimS), t = at(r.t, r.td, -trimT), far = Math.max(12, (r.sd[0] ? Math.abs(t[0] - s[0]) : Math.abs(t[1] - s[1])) / 2);
  return `M${s.map(n).join(",")}C${at(s, r.sd, far).map(n).join(",")} ${at(t, r.td, -far).map(n).join(",")} ${t.map(n).join(",")}`;
}
