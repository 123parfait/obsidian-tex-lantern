// How a row of pictures is drawn, the same in the editor and in the reading view: each picture takes its share of the
// line. The shares are the width numbers; without numbers, the shapes of the pictures (all equally high).

/** Natural sizes of pictures seen so far, by address: a row drawn again has its height at once. */
const sizes = new Map<string, [number, number]>();
const SIZES_KEPT = 500;
export function sizeOf(img: HTMLImageElement): [number, number] | null {
  if (img.complete && img.naturalWidth && img.naturalHeight) {
    const size: [number, number] = [img.naturalWidth, img.naturalHeight];
    sizes.delete(img.src); sizes.set(img.src, size);
    if (sizes.size > SIZES_KEPT) sizes.delete(sizes.keys().next().value as string);
    return size;
  }
  return sizes.get(img.src) ?? null;
}
export const shapeOf = (img: HTMLImageElement | null): number | null => { const s = img && sizeOf(img); return s ? s[0] / s[1] : null; };

/** Space between two pictures of a row (also in styles.css). */
export const GAP = 10;

/** Give each picture its share. Small pictures are never blown up: the row is at most as wide as they really are. */
export function share(row: HTMLElement, items: HTMLElement[], widths: (number | null)[]) {
  const imgs = items.map(i => i.querySelector("img"));
  const known = widths.every(w => w !== null);
  const shapes = imgs.map(shapeOf);
  items.forEach((item, i) => { item.setCssProps({ "--tl-ir-share": String(known ? widths[i] : shapes[i] ?? 1.4) }); });
  // At equal heights, the widest the row can be without blowing any picture up
  const real = imgs.map(img => (img ? sizeOf(img) : null));
  const gaps = GAP * (items.length - 1);
  let most = 0;
  if (real.every(r => r !== null)) {
    const h = Math.min(...real.map(r => r[1]));
    most = shapes.reduce<number>((sum, s) => sum + (s ?? 0) * h, 0);
    if (known) most = Math.max(most, widths.reduce<number>((a, w) => a + (w ?? 0), 0));
  }
  row.style.maxWidth = most ? `${Math.ceil(most + gaps)}px` : "";
}

/** The room a row has for its pictures (without the gaps), never more than the pictures really need. */
export function roomFor(width: number, imgs: (HTMLImageElement | null)[]): number {
  const real = imgs.map(img => (img ? sizeOf(img) : null)), gaps = GAP * (imgs.length - 1);
  if (real.some(r => r === null)) return Math.floor(width - gaps);
  const h = Math.min(...real.map(r => r![1]));
  return Math.floor(Math.min(width - gaps, real.reduce((sum, r) => sum + r![0] / r![1] * h, 0)));
}
