// 待插入 preview (「预览」 on the key line while picking): what is kept, as it will go in, in your order (⠿ dragged or
// Alt+↑↓), × to let one go, then 清空 · 返回摘选 · 插入正文. Split from talk-pick.ts.
import { T } from "../i18n";
import { type Picking, inOrder, pickedText } from "../tasks/pick";
import { type PickCtx, drawItem, editedItems, pickOrder, pickingOf, setPickOrder, setPicking, showHint, showPicking } from "./talk-pick";
import { keptWords } from "./talk-pick-keys";

/**
 * The preview of what is kept (「预览」): each piece as it will go in, with × to let it go, then 清空 · 返回摘选 ·
 * 插入正文. Opened again it closes.
 */
export function basket(c: PickCtx, show: boolean) {
  const old = c.dom.querySelector(".tl-talk-basket");
  old?.remove();
  const s = pickingOf(c.talk, c.answer), items = editedItems(c.a, c.talk, c.answer);
  if (!show || old || !s.picked.size) return;
  const box = createDiv({ cls: "tl-talk-basket" });
  box.createDiv({ cls: "tl-talk-basket-head", text: T(`待插入 · ${keptWords(items, s.picked)}（拖 ⠿ 或 Alt+↑↓ 调顺序）`, `To put in · ${keptWords(items, s.picked)} (drag ⠿ or Alt+↑↓ to reorder)`) });
  const list = box.createDiv({ cls: "tl-talk-basket-text" });
  const redo = (to: Picking) => { setPicking(c.talk, c.answer, to); showPicking(c.a, to); showHint(c); basket(c, false); if (to.picked.size) basket(c, true); };
  const order = inOrder(s.picked, pickOrder(c.talk, c.answer) ?? []);
  // in your order: ⠿ dragged, or Alt+↑↓ on a row, moves it (spec v0.9 T4 待插入); it goes in in this order
  const move = (k: number, to: number) => {
    const o = order.filter(x => x !== k);
    o.splice(Math.max(0, Math.min(o.length, to)), 0, k);
    setPickOrder(c.talk, c.answer, o); redo(s);
    c.dom.querySelector<HTMLElement>(`.tl-talk-basket-item[data-k="${k}"]`)?.focus({ preventScroll: true });
  };
  order.forEach((k, i) => {
    const row = list.createDiv({ cls: "tl-talk-basket-item", attr: { tabindex: "0", "data-k": String(k) } }), md = items[k]?.src.trim() ?? "";
    if (order.length > 1) {
      const grip = row.createSpan({ cls: "tl-talk-grip", text: "⠿", attr: { "aria-label": T("拖动调整顺序（也可以 Alt+↑↓）", "Drag to reorder (or Alt+↑↓)") } });
      grip.addEventListener("pointerdown", e => { e.preventDefault(); dragRow(list, row, e, to => move(k, to)); });
    }
    void drawItem(row.createDiv({ cls: "tl-talk-basket-md" }), md, !!items[k]?.whole);
    const x = row.createSpan({ cls: "tl-talk-x", text: "×", attr: { role: "button", "aria-label": T("移除", "Remove") } });
    x.addEventListener("mousedown", e => e.preventDefault());
    x.addEventListener("click", () => { const picked = new Set(s.picked); picked.delete(k); redo({ at: s.at, picked }); });
    row.addEventListener("keydown", e => {
      if (!e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
      e.preventDefault(); e.stopPropagation();
      move(k, i + (e.key === "ArrowUp" ? -1 : 1));
    });
  });
  const foot = box.createDiv({ cls: "tl-talk-basket-foot" });
  const btn = (text: string, run: () => void, cls = "") => { const b = foot.createEl("button", { cls: "tl-talk-basket-b " + cls, text }); b.addEventListener("mousedown", e => e.preventDefault()); b.addEventListener("click", run); };
  btn(T("清空", "Clear"), () => redo({ at: s.at, picked: new Set() }));
  btn(T("返回摘选", "Back to picking"), () => { basket(c, false); c.body.focus({ preventScroll: true }); });
  btn(T("插入正文", "Put into note"), () => { basket(c, false); c.insert(pickedText(items, s, pickOrder(c.talk, c.answer))); }, "mod-cta");
  c.body.insertAdjacentElement("afterend", box);
}

/** A row of the preview dragged by its ⠿: where it is let go among the rows = its new place. */
function dragRow(list: HTMLElement, row: HTMLElement, down: PointerEvent, to: (i: number) => void) {
  const doc = list.ownerDocument;
  row.addClass("is-dragging");
  const place = (y: number) => Array.from(list.querySelectorAll<HTMLElement>(".tl-talk-basket-item")).filter(r => r !== row).filter(r => { const b = r.getBoundingClientRect(); return b.top + b.height / 2 < y; }).length;
  const moveAt = (e: PointerEvent) => { row.style.transform = `translateY(${e.clientY - down.clientY}px)`; };
  const up = (e: PointerEvent) => { doc.removeEventListener("pointermove", moveAt); doc.removeEventListener("pointerup", up); row.removeClass("is-dragging"); row.style.removeProperty("transform"); to(place(e.clientY)); };
  doc.addEventListener("pointermove", moveAt); doc.addEventListener("pointerup", up);
}

