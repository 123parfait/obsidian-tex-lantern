// One gray line in the window of 整理资料: what is left at the AI in use (user 12-29: seen where you choose, not in
// another window). Nothing is shown where it cannot be known, so the line is never a guess.
import { T } from "../i18n";
import type { QuotaRow, QuotaService } from "../services/quota-service";
import { clock, leftLine } from "./quota-text";

/** Puts the line into `el` and keeps it up to date; what it gives back ends that. */
export type QuotaLine = (el: HTMLElement) => () => void;

const words = (r: QuotaRow | undefined): string => {
  if (!r || r.failed) return "";
  if (r.quota === undefined) return r.busy ? T("额度：正在查…", "Quota: asking…") : "";
  const text = r.quota ? leftLine(r.quota) : "";
  return text && T(`额度：${text}（${clock(r.at)} 查的）`, `Quota: ${text} (at ${clock(r.at)})`);
};

export const quotaLine = (quota: Pick<QuotaService, "rows" | "look" | "watch">): QuotaLine => el => {
  const line = el.createDiv({ cls: "tl-paper-foot tl-paper-quota" }), draw = () => { const t = words(quota.rows().find(r => r.inUse)); line.setText(t); line.toggle(!!t); }, end = quota.watch(draw);
  quota.look(false, true);
  draw();
  return end;
};
