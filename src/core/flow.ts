// A Mermaid flowchart as boxes and lines, and small edits of its text (0.5.5 灯笺): change the words in a box, take a
// box out, and AI's new version merged so that only the boxes you picked change. Every edit is a small change of the
// text you have: nothing is written anew, so your own layout, comments and styles stay.
// Only flowcharts (flowchart / graph). A line this cannot read is left alone. No editor here.

export interface FlowNode { id: string; label: string; /** Where its words stand in the code; null = it has none (its id is shown). */ at: { from: number; to: number } | null; /** Where it is first named. */ first: number }
export interface FlowEdge { from: string; to: string; /** The arrow with its words, spaces taken out. */ link: string; /** The statement it stands in. */ line: number }
/** A piece of a statement: boxes ("A & B") or the arrow between two such groups. */
interface Group { ids: string[]; from: number; to: number; own: [number, number][] }
interface Statement { line: number; from: number; to: number; groups: Group[]; links: { from: number; to: number; text: string }[] }
export interface Flow { nodes: Map<string, FlowNode>; edges: FlowEdge[]; statements: Statement[]; code: string }

const HEAD = /^\s*(?:flowchart|graph)\b/;
const OTHER = /^\s*(?:%%|subgraph\b|end\s*;?\s*$|direction\b|classDef\b|class\b|style\b|linkStyle\b|click\b|acc(?:Title|Descr)\b|$)/;
const ID = /^[\p{L}\p{N}_](?:[\p{L}\p{N}_.]|-(?![-.>ox]))*/u;
const SHAPES: [string, string][] = [["(((", ")))"], ["((", "))"], ["([", "])"], ["[[", "]]"], ["[(", ")]"], ["[/", "/]"], ["[\\", "\\]"], ["{{", "}}"], ["[", "]"], ["(", ")"], ["{", "}"], [">", "]"]];
const LINK = /^\s*[<ox]?(?:-{2,}[->ox]|={2,}[=>ox]|-\.+->?|~{3,})(?:\s*\|[^|\n]*\|)?\s*/;
const LINK_WORDS = /^\s*<?(?:--\s+[^\n]*?\s*-{2,}[->ox]|==\s+[^\n]*?\s*={2,}[=>ox]|-\.\s+[^\n]*?\s*\.+->?)\s*/;

export const isFlow = (code: string) => HEAD.test(code.replace(/^(?:\s*(?:%%[^\n]*)?\n)+/, "").replace(/^---\n[\s\S]*?\n---\n/, ""));

/** The words of a box as you see them. */
export const shownLabel = (s: string) => s.replace(/<br\s*\/?>/gi, " ").replace(/#quot;/g, '"').replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
/** The same with its line breaks, to be written over. */
export const linesOf = (s: string) => s.split(/<br\s*\/?>/i).map(shownLabel).join("\n");
/** Words written so that Mermaid takes them as words (`br` = how a line break is written there). */
export const written = (s: string, br = "<br>") => { const t = s.trim().replace(/\s*\n\s*/g, br); return /[()[\]{}"|<>;#&%/\\:`]/.test(t) || /^end$/i.test(t) ? `"${t.replace(/"/g, "#quot;")}"` : t; };

export function readFlow(code: string): Flow | null {
  if (!isFlow(code)) return null;
  const f: Flow = { nodes: new Map(), edges: [], statements: [], code };
  let at = 0, started = false;
  code.split("\n").forEach((text, line) => {
    const from = at;
    at += text.length + 1;
    if (!started) { started = HEAD.test(text); return; }
    if (OTHER.test(text)) return;
    const s = statement(code, text, from, line, f);
    if (s) f.statements.push(s);
  });
  return f;
}

function statement(code: string, text: string, base: number, line: number, f: Flow): Statement | null {
  const s: Statement = { line, from: base, to: base + text.length, groups: [], links: [] };
  let i = /^\s*/.exec(text)![0].length;
  const found: FlowNode[] = [];
  for (;;) {
    const g: Group = { ids: [], from: base + i, to: base + i, own: [] };
    for (;;) {
      const n = box(text, i, base);
      if (!n) return null;
      found.push(n.node); g.ids.push(n.node.id); g.own.push([base + i, base + n.end]);
      i = n.end; g.to = base + i;
      const and = /^\s*&\s*/.exec(text.slice(i));
      if (!and) break;
      i += and[0].length;
    }
    s.groups.push(g);
    const rest = text.slice(i);
    if (/^\s*;?\s*$/.test(rest)) break;
    const l = LINK.exec(rest) ?? LINK_WORDS.exec(rest);
    if (!l) return null;
    s.links.push({ from: base + i, to: base + i + l[0].length, text: code.slice(base + i, base + i + l[0].length).trim() });
    i += l[0].length;
  }
  for (const n of found) { const was = f.nodes.get(n.id); if (!was) f.nodes.set(n.id, n); else if (n.at && !was.at) f.nodes.set(n.id, { ...n, first: was.first }); }
  s.links.forEach((l, k) => { for (const a of s.groups[k].ids) for (const b of s.groups[k + 1].ids) f.edges.push({ from: a, to: b, link: l.text.replace(/\s+/g, ""), line }); });
  return s;
}

function box(text: string, i: number, base: number): { node: FlowNode; end: number } | null {
  const id = ID.exec(text.slice(i))?.[0];
  if (!id) return null;
  let end = i + id.length, node: FlowNode = { id, label: id, at: null, first: base + i };
  const shape = SHAPES.find(([open]) => text.startsWith(open, end));
  if (shape) {
    const [open, close] = shape, a = end + open.length, quoted = text[a] === '"';
    const stop = quoted ? text.indexOf('"', a + 1) + 1 : text.indexOf(close, a);
    if (stop <= a - (quoted ? 0 : 1) || !text.startsWith(close, stop)) return null;
    node = { ...node, label: quoted ? text.slice(a + 1, stop - 1) : text.slice(a, stop), at: { from: base + a, to: base + stop } };
    end = stop + close.length;
  }
  const cls = /^:::[\w-]+/.exec(text.slice(end));
  return { node, end: end + (cls?.[0].length ?? 0) };
}

/** Words without their spaces: a line break drawn on screen leaves none between two lines. */
const bare = (s: string) => shownLabel(s).replace(/\s+/g, "");
/** The boxes whose words are `shown` (a box drawn on screen is found again by its words). */
export const byLabel = (f: Flow, shown: string) => [...f.nodes.values()].filter(n => bare(n.label) === bare(shown)).map(n => n.id);

const cut = (code: string, from: number, to: number, put: string) => code.slice(0, from) + put + code.slice(to);

/** New words for a box: only those characters change. */
export function setLabel(code: string, id: string, words: string): string {
  const n = readFlow(code)?.nodes.get(id);
  if (!n || !words.trim()) return code;
  if (n.at) return cut(code, n.at.from, n.at.to, written(words, /<br\s*\/?>/i.exec(n.label)?.[0]));
  return cut(code, n.first, n.first + id.length, `${id}[${written(words)}]`);
}

/** A box taken out with its lines; one line in and one out: the two are joined (`link` says how, "" = they are not). */
export function removeNode(code: string, id: string, link: (from: string, to: string) => string = () => "-->"): string {
  const f = readFlow(code);
  if (!f?.nodes.has(id)) return code;
  const into = f.edges.filter(e => e.to === id && e.from !== id), out = f.edges.filter(e => e.from === id && e.to !== id);
  const join = into.length === 1 && out.length === 1 && into[0].from !== out[0].to ? link(into[0].from, out[0].to) : "", joinLine = join && `${into[0].from} ${join} ${out[0].to}`;
  const lines = code.split("\n");
  let joined = false;
  for (const s of [...f.statements].reverse()) {
    if (!s.groups.some(g => g.ids.includes(id))) continue;
    // the statement falls apart where the box was; a lone box named with its words elsewhere needs no line of its own
    const runs: string[] = [];
    let run = "", linked = false;
    const end = () => { if (run && (linked || /[^\p{L}\p{N}_.-]/u.test(run))) runs.push(run); run = ""; linked = false; };
    s.groups.forEach((g, k) => {
      const left = g.own.filter((_, j) => g.ids[j] !== id).map(([a, b]) => code.slice(a, b)).join(" & ");
      if (!left) { end(); return; }
      if (run) { run += " " + s.links[k - 1].text + " "; linked = true; }
      run += left;
    });
    end();
    const pad = /^\s*/.exec(lines[s.line])![0];
    if (join && !joined && s.line === Math.max(into[0].line, out[0].line)) { runs.push(joinLine); joined = true; }
    lines.splice(s.line, 1, ...runs.map(r => pad + r));
  }
  const word = new RegExp(`^\\s*(?:style|click)\\s+${id.replace(/[-.]/g, "\\$&")}\\s`);
  return lines.filter(l => !word.test(l)).join("\n");
}

/** What you changed by hand in it since AI wrote it (hand-changes.ts), told by the words of its boxes. */
export interface FlowHands { /** You took this box out. */ gone(label: string): boolean; /** You gave the box these words. */ words(id: string, theirs: string, mine: string): boolean; /** You put it in while AI was writing. */ late(label: string): boolean }

export interface FlowMerged { code: string; added: string[]; changed: string[]; lost: string[]; newLines: number; /** Lines between two boxes that are gone (not the ones a new box was put into), lines with other words or another arrow, and is anything else of the code different (its direction, a style). */ goneLines: string[]; otherLines: string[]; rest: boolean; /** The words the changed boxes had. */ was: string[]; /** What AI changed outside your pick: put back. */ kept: number; /** What you changed by hand and AI wrote as it was before: words left as yours, boxes you took out and that stay out. */ yours: number; stay: string[] }

const key = (e: FlowEdge) => e.from + "\u0000" + e.to;
const labelOf = (f: Flow, id: string) => shownLabel(f.nodes.get(id)?.label ?? id);

/**
 * AI's new code, with everything outside the picked boxes put back as you had it: the words of the other boxes, boxes
 * that went missing, lines between two boxes you did not pick. No pick = the whole chart may change.
 */
export function mergeFlow(old: string, neu: string, picked?: readonly string[], hand?: FlowHands | null): FlowMerged | null {
  const a = readFlow(old), theirs = readFlow(neu);
  if (!a || !theirs) return null;
  // Boxes you took out by hand and nobody asked for again stay out, and your own line stands where they were
  const stay: string[] = [], has = (l: string) => [...a.nodes.values()].some(n => shownLabel(n.label) === l), yourLink = (from: string, to: string) => { const e = a.edges.find(x => x.from === from && x.to === to); return e ? linkIn(old, a, e) : ""; };
  for (const id of theirs.nodes.keys()) { const l = labelOf(theirs, id); if (!a.nodes.has(id) || labelOf(a, id) !== l) if (hand?.gone(l) && !has(l)) { neu = removeNode(neu, id, yourLink); stay.push(l); } }
  // where you put the boxes (flow-place.ts) is yours: that line is taken from your code, whatever AI did to it
  const spots = (c: string) => c.split("\n").filter(l => /^\s*%%\s*lantern-places:/.test(l)), mine = spots(old);
  let code = neu.split("\n").filter(l => !spots(l).length).join("\n").replace(/\s+$/, ""), kept = 0, yours = 0;
  const free = (id: string) => (!picked || picked.includes(id)) && !hand?.late(labelOf(a, id));
  for (const [id, n] of a.nodes) {
    const b = readFlow(code)!, now = b.nodes.get(id);
    if (now && hand?.words(id, labelOf(b, id), labelOf(a, id))) { code = setLabel(code, id, n.label); yours++; continue; }
    if (free(id)) continue;
    if (!now) { code += `\n${indent(old)}${old.slice(...nameOf(a, id))}`; kept++; }
    else if (labelOf(b, id) !== labelOf(a, id)) { code = n.at ? putBack(code, id, old.slice(n.at.from, n.at.to)) : setLabel(code, id, n.label); kept++; }
  }
  const there = readFlow(code)!, lines = new Set(there.edges.map(key)), late = (id: string) => !!hand?.late(labelOf(a, id));
  for (const e of a.edges) if (!lines.has(key(e)) && there.nodes.has(e.from) && there.nodes.has(e.to) && ((!free(e.from) && !free(e.to)) || late(e.from) || late(e.to))) { code += `\n${indent(old)}${e.from} ${linkIn(old, a, e)} ${e.to}`; kept++; }
  const b = readFlow(code)!, was = new Set(a.edges.map(key));
  const added = [...b.nodes.keys()].filter(id => !a.nodes.has(id)), changed = [...a.nodes.keys()].filter(id => b.nodes.has(id) && labelOf(a, id) !== labelOf(b, id)), now = new Map(b.edges.map(e => [key(e), e]));
  const name = (e: FlowEdge) => `${labelOf(a, e.from)} → ${labelOf(a, e.to)}`, left = (e: FlowEdge) => b.nodes.has(e.from) && b.nodes.has(e.to);
  return {
    goneLines: a.edges.filter(e => !now.has(key(e)) && left(e) && !through(b, e, added)).map(name), otherLines: a.edges.filter(e => now.has(key(e)) && now.get(key(e))!.link !== e.link).map(name),
    rest: restOf(old, a) !== restOf(code, b), was: changed.map(id => labelOf(a, id)), changed,
    code: [code, ...mine].join("\n"), kept, yours, stay, added, lost: [...a.nodes.keys()].filter(id => !b.nodes.has(id)).map(id => labelOf(a, id)), newLines: b.edges.filter(e => !was.has(key(e))).length,
  };
}
/** From one box to the other by way of new ones only. */
function through(f: Flow, e: FlowEdge, added: readonly string[]): boolean {
  const seen = new Set<string>(), at = f.edges.filter(x => x.from === e.from && added.includes(x.to)).map(x => x.to);
  for (let id = at.pop(); id; id = at.pop()) {
    if (seen.has(id)) continue;
    seen.add(id);
    for (const x of f.edges) if (x.from === id) { if (x.to === e.to) return true; if (added.includes(x.to)) at.push(x.to); }
  }
  return false;
}
/** What is neither a box nor a line between them: the direction, styles, groups. */
const restOf = (code: string, f: Flow) => { const own = new Set(f.statements.map(s => s.line)); return code.split("\n").filter((l, i) => !own.has(i) && l.trim() && !/^\s*%%/.test(l)).map(l => l.trim().replace(/\s+/g, " ").replace(/;$/, "").replace(/^graph\b/, "flowchart").replace(/\bTB$/, "TD")).sort().join("\n"); };
const indent = (code: string) => /\n([ \t]+)\S/.exec(code)?.[1] ?? "";
/** A box as it is first written with its words. */
function nameOf(f: Flow, id: string): [number, number] {
  const n = f.nodes.get(id)!;
  for (const s of f.statements) for (const g of s.groups) for (let j = 0; j < g.ids.length; j++) if (g.ids[j] === id && (!n.at || (g.own[j][0] <= n.at.from && g.own[j][1] >= n.at.to))) return g.own[j];
  return [n.first, n.first + id.length];
}
function putBack(code: string, id: string, raw: string): string {
  const n = readFlow(code)!.nodes.get(id)!;
  return n.at ? cut(code, n.at.from, n.at.to, raw) : cut(code, n.first, n.first + id.length, `${id}[${raw}]`);
}
function linkIn(old: string, f: Flow, e: FlowEdge): string {
  const s = f.statements.find(x => x.line === e.line)!, k = s.links.findIndex((l, i) => l.text.replace(/\s+/g, "") === e.link && s.groups[i].ids.includes(e.from));
  return s.links[Math.max(0, k)].text;
}

export const sameFlow = (m: FlowMerged) => !m.added.length && !m.changed.length && !m.lost.length && !m.newLines && !m.goneLines.length && !m.otherLines.length && !m.rest;

/** A ```mermaid block and nothing else: its fences and its code. */
export function flowBlock(text: string): { open: string; code: string; close: string } | null {
  const m = /^(\s*```+\s*mermaid[^\n]*\n)([\s\S]*?)(\n\s*```+\s*)$/.exec(text);
  return m && isFlow(m[2]) ? { open: m[1], code: m[2], close: m[3] } : null;
}
/** The first flowchart in an answer (in a block, or bare). */
export function findFlow(text: string): string | null {
  const m = /```+\s*mermaid[^\n]*\n([\s\S]*?)\n\s*```/.exec(text)?.[1] ?? text.trim();
  return isFlow(m) ? m : null;
}
/** The code for the preview only: new and changed boxes in green. */
export const lit = (m: FlowMerged) => { const ids = [...m.added, ...m.changed]; return m.code + (ids.length ? `\nclassDef tlNew fill:#dcf5e4,stroke:#16a34a,color:#14532d\nclass ${ids.join(",")} tlNew` : ""); };
