// The buttons of a window that asks something: ← → (and ↑ ↓) go from one to the other, as everywhere in TeX Lantern;
// Tab, Enter and Esc work as in every window of Obsidian.
export function buttonKeys(row: HTMLElement) {
  row.addEventListener("keydown", e => {
    const by = e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : 0;
    if (!by || e.ctrlKey || e.metaKey || e.altKey) return;
    // as they stand on screen (a theme or a phone may turn their order round)
    const all = Array.from(row.querySelectorAll("button")).sort((a, b) => { const p = a.getBoundingClientRect(), q = b.getBoundingClientRect(); return p.left - q.left || p.top - q.top; });
    const at = all.findIndex(b => b === row.ownerDocument.activeElement);
    if (at < 0) return;
    e.preventDefault(); e.stopPropagation();
    all[Math.max(0, Math.min(all.length - 1, at + by))].focus();
  });
}
