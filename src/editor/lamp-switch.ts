// 「灯痕：只显示没处理完的 ▾」 at the top right of the editor (design board 7): which 灯痕 show, switched where you
// see them. Only in a note that has discussions (a plain note shows nothing of it, board 12); the same choice as
// Settings → 高级 → 讨论标记 and the command. Drawn by the plugin only, never in the note.
import type { EditorState, Extension } from "@codemirror/state";
import { EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";
import { T } from "../i18n";
import { LAMP_SHOWS, type Lamp, type LampShow, lampShowLabel } from "./lamps";
import { press } from "./press";
import { talkAnchors } from "./talk-anchors";
import { taskMarks, taskRev } from "./task-marks";

export interface LampSwitchHost {
  /** Every 灯痕 of the note, shown or not. */
  lamps(state: EditorState): readonly Lamp[];
  show(): LampShow;
  set(show: LampShow): void;
}

const short = (s: LampShow) => (s === "all" ? T("全部显示", "all") : s === "open" ? T("只显示没处理完的", "still open") : T("全部隐藏", "hidden"));
export const switchWord = (s: LampShow) => T(`灯痕：${short(s)} ▾`, `Marks: ${short(s)} ▾`);

class LampSwitch {
  private el: HTMLElement;
  private menu: HTMLElement | null = null;
  constructor(readonly view: EditorView, private host: LampSwitchHost) {
    this.el = view.dom.createDiv({ cls: "tl-lamp-switch", attr: { role: "button", "aria-label": T("哪些讨论标记（灯痕）显示", "Which discussion marks show") } });
    press(this.el, () => { if (this.menu) this.close(); else this.open(); });
    this.sync();
    view.scrollDOM.addEventListener("scroll", this.look, { passive: true });
  }
  update(u: ViewUpdate) {
    if (u.geometryChanged || u.docChanged) this.look();
    const f = (x: typeof taskRev | typeof taskMarks | typeof talkAnchors) => u.startState.field(x as never, false) !== u.state.field(x as never, false);
    if (f(taskRev) || f(taskMarks) || f(talkAnchors)) this.sync();
  }
  /** Shown only while the note has discussions; says the choice now. */
  sync() {
    const any = this.host.lamps(this.view.state).length > 0;
    this.el.toggleClass("is-shown", any);
    this.el.setText(switchWord(this.host.show()));
    if (!any) this.close();
    this.look();
  }
  /** It floats: never over a discussion box (its 收起 is right there) or the note's title (user test 12-25). */
  private look = () => this.view.requestMeasure({
    key: this,
    read: () => {
      const me = this.el.getBoundingClientRect(), top = this.view.scrollDOM;
      const under = (r: DOMRect) => r.width > 0 && r.right > me.left - 4 && r.left < me.right + 4 && r.bottom > me.top - 2 && r.top < me.bottom + 2;
      const title = top.querySelector(".inline-title"), words = title && top.ownerDocument.createRange();
      if (title && words) words.selectNodeContents(title);
      return me.width > 0 && (Array.from(top.querySelectorAll(".tl-talk.is-open > .tl-talk-box")).some(b => under(b.getBoundingClientRect())) || Array.from(words?.getClientRects() ?? []).some(under));
    },
    write: over => { this.el.toggleClass("is-over", over); if (over) this.close(); },
  });
  private open() {
    const m = this.view.dom.createDiv({ cls: "tl-lamp-switch-menu", attr: { role: "listbox" } });
    for (const s of LAMP_SHOWS) {
      const on = s === this.host.show();
      const row = m.createDiv({ cls: "tl-lamp-switch-item" + (on ? " is-on" : ""), text: (on ? "✓ " : "　") + lampShowLabel(s), attr: { role: "option", "aria-selected": String(on) } });
      press(row, () => { this.host.set(s); this.close(); this.sync(); });
    }
    this.menu = m;
    window.setTimeout(() => this.view.dom.ownerDocument.addEventListener("pointerdown", this.away, true), 0);
  }
  private away = (e: Event) => { if (!this.menu?.contains(e.target as Node) && !this.el.contains(e.target as Node)) this.close(); };
  private close() { this.menu?.remove(); this.menu = null; this.view.dom.ownerDocument.removeEventListener("pointerdown", this.away, true); }
  destroy() { this.close(); this.view.scrollDOM.removeEventListener("scroll", this.look); this.el.remove(); }
}

export function lampSwitch(host: LampSwitchHost): Extension {
  return ViewPlugin.define(view => new LampSwitch(view, host));
}
