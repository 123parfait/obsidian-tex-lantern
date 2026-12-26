// Reading view, embeds of notes and PDF export: pictures written on one line are put side by side. The elements
// Obsidian made stay as they are (its click, menu and links go on working); they are only put into a row.
import { isRow } from "./rows";
import { share } from "./row-dom";

const PICTURE = /\.(?:png|jpe?g|gif|bmp|svg|webp|avif)(?:[#?|].*)?$/i;

/** This node when it is one picture (an embed, or a plain img), else null. */
function picture(n: Node): HTMLElement | null {
  if (n.nodeType !== 1) return null;
  const el = n as HTMLElement;
  if (el.tagName === "IMG") return el;
  if (!el.classList.contains("internal-embed")) return null;
  return el.classList.contains("image-embed") || PICTURE.test(el.getAttribute("src") ?? "") ? el : null;
}

function widthOf(el: HTMLElement): number | null {
  const n = parseInt(el.getAttribute("width") ?? el.querySelector("img")?.getAttribute("width") ?? /(?:^|\|)(\d{1,5})(?:x\d+)?$/.exec(el.getAttribute("alt") ?? "")?.[1] ?? "");
  return n > 0 ? n : null;
}

/** The runs of pictures of a paragraph that were written on one line each: nothing but pictures between two line ends. */
export function runsOf(p: HTMLElement): HTMLElement[][] {
  const runs: HTMLElement[][] = [];
  let run: HTMLElement[] = [], clean = true;
  const end = () => { if (clean && run.length) runs.push(run); run = []; clean = true; };
  for (const n of Array.from(p.childNodes)) {
    const pic = picture(n);
    if (pic) run.push(pic);
    else if ((n as HTMLElement).tagName === "BR") end();
    else if (n.nodeType === 3) {
      const parts = (n.textContent ?? "").split("\n");
      parts.forEach((t, i) => { if (i) end(); if (t.trim()) clean = false; });
    } else if (n.nodeType === 1) clean = false;
  }
  end();
  return runs;
}

export function readingRows(root: HTMLElement) {
  const ps = Array.from(root.querySelectorAll<HTMLElement>("p"));
  if (root.tagName === "P") ps.push(root);
  for (const p of ps) {
    if (p.querySelector(".tl-ir-row")) continue;
    for (const run of runsOf(p)) {
      const widths = run.map(widthOf);
      if (!isRow(widths)) continue;
      const row = p.ownerDocument.createElement("span");
      row.className = "tl-ir-row";
      const box = p.ownerDocument.createElement("span"); // its width decides between side by side and one under the other
      box.className = "tl-ir-read";
      box.appendChild(row);
      p.insertBefore(box, run[0]);
      const items = run.map(pic => {
        const item = p.ownerDocument.createElement("span");
        item.className = "tl-ir-item";
        item.appendChild(pic);
        row.appendChild(item);
        return item;
      });
      const draw = () => share(row, items, widths);
      draw();
      // The pictures come later (Obsidian fills its embeds after this): "load" does not bubble, but it can be caught on its way down
      row.addEventListener("load", draw, true);
    }
  }
}
