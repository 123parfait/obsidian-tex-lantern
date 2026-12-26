// The side-by-side panel of ready discussions (0.5.2, design: mockups/ready-panel-full.png): what it holds and where
// each discussion is. The one rule: a discussion is in one place at a time. The cursor at its request (its box open
// there) → it is there, and the panel only shows a chip "① open in place" for it; the cursor leaves → it is back in
// the panel. Everything here is plain state (one per editor) and pure steps on it: no drawing, no editor.

/** Columns shown side by side at most (a narrow pane shows them one above the other: still these two). */
export const PANEL_COLS = 2;
/** Talks with a number key (1–9). */
export const PANEL_KEYS = 9;

export interface PanelState {
  /** The panel is shown (the bubble, Alt+/ or a number opened it; Esc or its last column closed it). */
  open: boolean;
  /** The ready discussions it holds, in the order they became ready: ① is the first. */
  order: readonly number[];
  /** Their numbers, one for each in `order`. While the panel is open a number never moves: ① leaving leaves ② as ②, and a new one takes the next number not used; closed, they are 1, 2, 3… again. */
  nums: readonly number[];
  /** Folded to chips with —: they stay in the row at the top, a click or their number brings them back. */
  min: readonly number[];
  /** Shown alone, the whole panel wide (F or ▢); null = side by side. */
  zoom: number | null;
  /** The first column shown, counted in the columns that can show (Alt+→ past the last one moves it on). */
  first: number;
  /** The column the keys act on (the bunny goes with it). */
  active: number | null;
}

export const EMPTY_PANEL: PanelState = { open: false, order: [], nums: [], min: [], zoom: null, first: 0, active: null };

/** Where one discussion is now. */
export type TalkWhere = "inline" | "column" | "chip" | "none";

const without = (list: readonly number[], talk: number) => list.filter(x => x !== talk);

/** The discussions that can be a column now: held, not folded to a chip, not open in place. */
function showable(p: PanelState, inline: readonly number[]): number[] {
  return p.order.filter(t => !p.min.includes(t) && !inline.includes(t));
}

/** The columns shown now, left to right (none while the panel is closed). */
export function columns(p: PanelState, inline: readonly number[] = []): number[] {
  if (!p.open) return [];
  const can = showable(p, inline);
  if (p.zoom !== null && can.includes(p.zoom)) return [p.zoom];
  // Only one left to show: it fills the panel
  const first = Math.max(0, Math.min(p.first, can.length - PANEL_COLS));
  return can.slice(first, first + PANEL_COLS);
}

/** Where a discussion is: open in place wins, then a column, then a chip in the row at the top. */
export function whereIs(p: PanelState, talk: number, inline: readonly number[] = []): TalkWhere {
  if (inline.includes(talk)) return "inline";
  if (!p.order.includes(talk)) return "none";
  return columns(p, inline).includes(talk) ? "column" : "chip";
}

const numIn = (p: PanelState, talk: number): number => { const i = p.order.indexOf(talk); return i < 0 ? 0 : p.nums[i] ?? i + 1; };
/** Its number on screen: 1 for the first one held ("" = not held); drawn in a small round mark. */
export const numOf = (p: PanelState, talk: number): string => { const n = numIn(p, talk); return n ? String(n) : ""; };
/** Its label: ① for the first one held, and so on ("" = not held). */
export const labelOf = (p: PanelState, talk: number): string => { const n = numIn(p, talk); return n ? String.fromCharCode(0x2460 + Math.min(n - 1, 19)) : ""; };
/** The discussion a number key means (undefined = none has that number now). */
export const talkOfNum = (p: PanelState, n: number): number | undefined => { const i = p.nums.indexOf(n); return i < 0 ? undefined : p.order[i]; };
const counted = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

/**
 * The ready discussions of this note now (in the order they became ready): new ones join at the end, ones that are
 * not ready any more (taken, cancelled, gone) leave. The panel closes when nothing is left.
 */
export function syncReady(p: PanelState, ready: readonly number[]): PanelState {
  const order = [...p.order.filter(t => ready.includes(t)), ...ready.filter(t => !p.order.includes(t))];
  if (order.length === p.order.length && order.every((t, i) => t === p.order[i]) && p.nums.length === order.length) return p;
  // Open with columns shown: a new answer comes in as a chip (spec v0.9 T6: never pushes a column you read out)
  const come = p.open && showable(p, []).length ? order.filter(t => !p.order.includes(t)) : [];
  const min = [...p.min.filter(t => order.includes(t)), ...come], zoom = p.zoom !== null && order.includes(p.zoom) ? p.zoom : null;
  const active = p.active !== null && order.includes(p.active) ? p.active : null;
  const open = p.open && order.length > 0;
  let nums: number[];
  if (!open) nums = counted(order.length);
  else {
    let next = Math.max(0, ...p.nums);
    nums = order.map(t => { const n = numIn(p, t); return n || ++next; });
  }
  return { ...p, order, nums, min, zoom, active, open };
}

/** Open the panel (the bubble, Alt+/): the first column it shows is the one the keys act on. */
export function openPanel(p: PanelState, inline: readonly number[] = []): PanelState {
  if (!p.order.length) return p;
  const q = { ...p, open: true };
  const cols = columns(q, inline);
  return { ...q, active: q.active !== null && cols.includes(q.active) ? q.active : cols[0] ?? null };
}
export const closePanel = (p: PanelState): PanelState => (p.open ? { ...p, open: false, zoom: null, nums: counted(p.order.length) } : p);

/**
 * A number key or a click on a chip: that discussion becomes a column and the one the keys act on. With both columns
 * full it takes the place of the one you touched last (spec v0.9 T6), which goes to a chip; the other stays put.
 */
export function bring(p: PanelState, talk: number, inline: readonly number[] = []): PanelState {
  if (!p.order.includes(talk) || inline.includes(talk)) return p;
  const shown = columns(p, inline), act = p.active;
  if (p.open && p.zoom === null && !shown.includes(talk) && shown.length >= PANEL_COLS && act !== null && shown.includes(act)) {
    const order = [...p.order], nums = [...p.nums], i = order.indexOf(talk), j = order.indexOf(act);
    [order[i], order[j]] = [order[j], order[i]]; [nums[i], nums[j]] = [nums[j], nums[i]];
    return { ...p, order, nums, min: [...without(p.min, talk), act], active: talk };
  }
  let q: PanelState = { ...p, open: true, min: without(p.min, talk), zoom: p.zoom !== null && p.zoom !== talk ? null : p.zoom, active: talk };
  // Not among the columns shown: the row moves so that it is (it becomes the last column)
  const can = showable(q, inline), i = can.indexOf(talk), cols = columns(q, inline);
  if (!cols.includes(talk)) q = { ...q, first: Math.max(0, i - PANEL_COLS + 1) };
  return q;
}

/** — : folded to a chip. The keys go to the column that is left. */
export function minimize(p: PanelState, talk: number, inline: readonly number[] = []): PanelState {
  if (!p.order.includes(talk) || p.min.includes(talk)) return p;
  const q: PanelState = { ...p, min: [...p.min, talk], zoom: p.zoom === talk ? null : p.zoom };
  const cols = columns(q, inline);
  return { ...q, active: q.active === talk || (q.active !== null && !cols.includes(q.active)) ? cols[0] ?? null : q.active };
}

/** ✕ : not shown in the panel any more (its answer is not dropped: its line in the note still says it is ready). */
export function closeOne(p: PanelState, talk: number, inline: readonly number[] = []): PanelState {
  if (!p.order.includes(talk)) return p;
  const q = syncReady(p, without(p.order, talk));
  const cols = columns(q, inline);
  return { ...q, active: q.active !== null && cols.includes(q.active) ? q.active : cols[0] ?? null };
}

/** F or ▢ : this one alone, or back to side by side. */
export function toggleZoom(p: PanelState, talk: number): PanelState {
  if (!p.order.includes(talk)) return p;
  return p.zoom === talk ? { ...p, zoom: null } : { ...p, zoom: talk, min: without(p.min, talk), active: talk };
}

/**
 * Which discussions are open in place in an editor: their box is open there (the cursor is at them). Those leave
 * the panel while they are there; nothing else decides it.
 */
export function inlineOf(open: readonly number[], held: readonly number[]): number[] { return open.filter(t => held.includes(t)); }
