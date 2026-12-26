// Small helpers the practice levels share for their checks.
import type { Check } from "./levels";

export const fix = (zh: boolean, z: string, e: string): Check => ({ ok: false, fix: zh ? z : e });
export const OK: Check = { ok: true };
/** Full-width symbols mean the input method is in Chinese mode. */
export const fullWidth = (a: string, chars: string) => [...chars].some(c => a.includes(c));
export const IME = (zh: boolean) => fix(zh, "看起来输入法是中文：切到英文（按 Shift）再打符号", "Looks like a full-width (Chinese) symbol: switch the input method to English for symbols");

