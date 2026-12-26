// Pinning, in the one panel of this note's discussions (S4+, design board 8):
//   钉到面板 on a discussion open in place → it becomes a column of the panel, also while AI is still at it
//   钉住 in the panel's top row → the panel stays: answers that come back join it, and it does not fold away when its
//                                   last column leaves (it shows the list then). Kept on this device.
import { StateEffect } from "@codemirror/state";

/** A discussion goes into the panel as a column (from the box open in place). */
export const pinTalk = StateEffect.define<number>();

const KEY = "tex-lantern-panel-pinned";
export const panelPinned = (): boolean => { try { return window.localStorage?.getItem(KEY) === "1"; } catch { return false; } };
export function setPanelPinned(on: boolean) { try { if (on) window.localStorage?.setItem(KEY, "1"); else window.localStorage?.removeItem(KEY); } catch { /* storage off: for this run only */ } }
