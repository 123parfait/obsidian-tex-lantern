// The row of words under a request in a narrow note (user 12-27: 「页面收窄的话，enter 就在下面了」): it stays one line, with
// 发送 and × at its end. What does not fit gives way one step at a time, what you need least first; nothing is lost:
//   1  笔记范围：自动（先这一篇） is said shorter   2  发送预览 goes under ···   3  思考 goes under ···
//   4  only the kind you chose is written (a click still changes it), and 笔记范围 ends in … where even that is too long
//   5  笔记范围 goes under ··· too, and 发送 ↵ is only ↵ (a note as narrow as a side bar)

/** The steps, as classes of the row (44-request-box.css hides what each one takes away). */
export const FIT = { ref: "is-fit-ref", sent: "is-fit-sent", think: "is-fit-think", kind: "is-fit-kind", bare: "is-fit-bare" } as const;
const STEPS = Object.values(FIT);

/** Takes as few steps as the width asks for; `draw` writes the words of the step it is at. */
export function fitRow(row: HTMLElement, draw: () => void) {
  const at = (n: number) => { STEPS.forEach((c, i) => row.toggleClass(c, i < n)); draw(); };
  at(0);
  if (!row.clientWidth) return; // not on screen yet: asked again when it is
  for (let n = 1; n <= STEPS.length && row.scrollWidth > row.clientWidth; n++) at(n);
}
