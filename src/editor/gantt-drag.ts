// Dragging a bar of a progress chart (0.5.5 灯笺 ⑨): its middle moves it, its ends make it longer or shorter, a day at a
// time, with the days said beside it. Nothing is written before you let go; Esc leaves it where it was. By mouse, pen
// or finger.
import { type Task, dayText } from "../core/gantt";
import { T } from "../i18n";

const FAR = 4, EDGE = 9;
export type Grip = "move" | "start" | "end";

/** Which part of a bar is under the pointer. */
export function gripAt(bar: Element, task: Task, x: number, touch: boolean): Grip {
  const r = bar.getBoundingClientRect(), edge = Math.min(touch ? 2 * EDGE : EDGE, r.width / 4);
  return task.milestone ? "move" : x < r.left + edge ? "start" : x > r.right - edge ? "end" : "move";
}
const said = (n: number) => { const [, m, d] = dayText(n).split("-").map(Number); return T(`${m}月${d}日`, new Date(n * 86400000).toLocaleDateString("en", { month: "short", day: "numeric", timeZone: "UTC" })); };
/** 「4月1日 到 5月14日 · 44 天」 */
export const daysWords = (t: Task, a: number, z: number) => (t.milestone ? said(a) : `${said(a)} ${T("到", "to")} ${said(z - 1)} · ${z - a} ${T("天", z - a === 1 ? "day" : "days")}`);

export interface Press {
  svg: SVGSVGElement; bar: SVGGElement; task: Task;
  /** A day's width on the screen. */
  day: number;
  tip: HTMLElement;
  click(): void; start(): void; drop(start: number, end: number): void;
}
export function pressBar(e: PointerEvent, o: Press) {
  const win = o.svg.ownerDocument.defaultView ?? window, grip = gripAt(o.bar, o.task, e.clientX, e.pointerType === "touch");
  const scale = (o.svg.getBoundingClientRect().width || 1) / (o.svg.viewBox.baseVal.width || 1);
  const rect = o.bar.querySelector("rect"), text = o.bar.querySelector("text"), x0 = +(rect?.getAttribute("x") ?? 0), w0 = +(rect?.getAttribute("width") ?? 0), t0 = +(text?.getAttribute("x") ?? 0);
  let going = false, a = o.task.start, z = o.task.end;
  const show = (l: number, r: number) => { // days its left and right end moved
    const dx = l * o.day / scale, wide = (r - l) * o.day / scale;
    if (rect) { rect.setAttribute("x", String(x0 + dx)); rect.setAttribute("width", String(Math.max(2, w0 + wide))); text?.setAttribute("x", String(t0 + dx + wide / 2)); }
    else if (l) o.bar.setAttribute("transform", `translate(${dx},0)`); else o.bar.removeAttribute("transform");
  };
  const move = (m: PointerEvent) => {
    if (m.pointerId !== e.pointerId) return;
    const x = m.clientX - e.clientX;
    if (!going) {
      if (Math.abs(x) < FAR) return;
      going = true; o.start();
      o.svg.classList.add("tl-gantt-dragging"); o.svg.closest(".cm-embed-block")?.classList.add("tl-part-dragged"); o.bar.classList.add("tl-gantt-held"); o.tip.show();
    }
    m.preventDefault();
    const by = Math.round(x / o.day), t = o.task;
    a = grip === "end" ? t.start : Math.min(t.start + by, grip === "start" ? t.end - 1 : Infinity);
    z = grip === "start" ? t.end : Math.max(t.end + by, grip === "end" ? t.start + 1 : -Infinity);
    show(a - t.start, z - t.end);
    const r = o.bar.getBoundingClientRect(), box = o.tip.offsetParent?.getBoundingClientRect();
    o.tip.setText(daysWords(t, a, z));
    o.tip.setCssProps({ "--tl-x": `${r.left - (box?.left ?? 0)}px`, "--tl-y": `${r.top - (box?.top ?? 0) - 28}px` });
  };
  const end = () => {
    win.removeEventListener("pointermove", move, true); win.removeEventListener("pointerup", up, true); win.removeEventListener("pointercancel", stop, true); win.removeEventListener("keydown", key, true);
    o.svg.classList.remove("tl-gantt-dragging"); o.svg.closest(".cm-embed-block")?.classList.remove("tl-part-dragged"); o.bar.classList.remove("tl-gantt-held"); o.tip.hide();
  };
  const stop = () => { end(); show(0, 0); };
  const up = (m: PointerEvent) => {
    if (m.pointerId !== e.pointerId) return;
    end();
    if (!going) { o.click(); return; }
    m.preventDefault(); m.stopPropagation();
    if (a === o.task.start && z === o.task.end) show(0, 0); else o.drop(a, z);
  };
  const key = (k: KeyboardEvent) => { if (k.key === "Escape") { k.preventDefault(); k.stopPropagation(); stop(); } };
  win.addEventListener("pointermove", move, true); win.addEventListener("pointerup", up, true); win.addEventListener("pointercancel", stop, true); win.addEventListener("keydown", key, true);
}
