// The menu of the light at the bottom right: finding and settings, what has to do with the whole note or the whole
// plugin (user 12-27; what has to do with the line you are on is in the lantern's menu, editor/lantern-menu.ts).
// Obsidian's own menu, so its keys are Obsidian's: arrows, Enter, Esc.
import { type App, Menu } from "obsidian";
import type { EditorView } from "@codemirror/view";
import type { AiCtx, ShellCtx } from "../plugin-context";
import { T } from "../i18n";
import { TALK_ICON } from "./talk-tab";
import { LAMP_SHOWS, lampShowLabel, redrawLamps } from "../editor/lamps";
import { pastHostOf } from "../editor/past-panel";
import { togglePast } from "../editor/ready-panel";
import { openQuota } from "./quota-card";
import { clock, shortText } from "./quota-text";
import { openSearch } from "../editor/search-key";

/** The editor of the note you are in (none: no note open, or it is shown for reading). */
function editorNow(app: App): EditorView | null {
  const info = app.workspace.activeEditor as { editor?: { cm?: EditorView }; getMode?(): string } | null | undefined;
  return info?.getMode?.() === "preview" ? null : info?.editor?.cm ?? null;
}

/** A name with something in gray at the right: how many there are, what is chosen now. */
function named(name: string, gray: string): string | DocumentFragment {
  if (!gray) return name;
  const f = createFragment();
  f.append(createSpan({ text: name }), createSpan({ cls: "tl-menu-gray", text: gray }));
  return f;
}

type Host = AiCtx & Pick<ShellCtx, "app" | "manifest" | "paintLight" | "openSources">;

/** What is left at the AI in use, if that is known already ("" = not): nothing is asked for a menu or for pointing at the light. An older number says from when it is. */
export function quotaNow(p: Pick<AiCtx, "aiService">, now = Date.now()): string {
  const r = p.aiService.quota.known(), text = r?.quota ? shortText(r.quota, now).text : "";
  return !r || !text ? "" : r.fresh ? text : T(`${text}（${clock(r.at)}）`, `${text} (${clock(r.at)})`);
}

/** 灯痕: which of the small lanterns in the text show. */
function marksMenu(plugin: Host, m: Menu): Menu {
  const s = plugin.settings;
  for (const v of LAMP_SHOWS) m.addItem(i => i.setTitle(lampShowLabel(v)).setChecked(v === s.lampShow).onClick(() => { s.lampShow = v; void plugin.saveNow(); redrawLamps(plugin.tasks.places.views); }));
  return m;
}

/** Opens it above the light. `pause` = pauses or goes on. */
export function openLightMenu(plugin: Host, light: HTMLElement, pause: () => void) {
  const view = editorNow(plugin.app), talks = view?.state.facet(pastHostOf)?.rows(view).length ?? 0, on = plugin.settings.enabled;
  const r = light.getBoundingClientRect(), at = { x: r.left, y: r.top - 4 }, m = new Menu();
  // (the small windows below have 「‹ 返回」, back to here; a menu closes on the very click that opens it, so a moment later)
  const back = () => { window.setTimeout(() => openLightMenu(plugin, light, pause), 0); };
  m.addItem(i => i.setTitle(named(T("本篇的讨论", "This note's discussions"), talks ? String(talks) : "")).setIcon(TALK_ICON).setSection("find").setDisabled(!view).onClick(() => { if (view) togglePast(view, true); }));
  m.addItem(i => i.setTitle(T("搜索讨论", "Search discussions")).setIcon("search").setSection("find").onClick(() => { openSearch(view, back); }));
  m.addItem(i => {
    i.setTitle(named(T("灯痕", "Lantern marks"), lampShowLabel(plugin.settings.lampShow))).setIcon("eye").setSection("find");
    const sub = (i as unknown as { setSubmenu?(): Menu }).setSubmenu?.(); // in Obsidian, not in its published types
    if (sub) marksMenu(plugin, sub); else i.onClick(() => { marksMenu(plugin, new Menu()).showAtPosition(at); });
  });
  const sources = plugin.openSources;
  if (sources) m.addItem(i => i.setTitle(T("整理资料…", "Sort your sources…")).setIcon("library").setSection("find").onClick(() => { sources(back); }));
  const q = quotaNow(plugin);
  m.addItem(i => i.setTitle(named(T("额度", "Quota"), q)).setIcon("gauge").setSection("plugin").onClick(() => { openQuota(plugin, light, undefined, back); }));
  m.addItem(i => i.setTitle(on ? T("暂停 TeX Lantern", "Pause TeX Lantern") : T("继续 TeX Lantern", "Resume TeX Lantern")).setIcon(on ? "pause" : "play").setSection("plugin").onClick(pause));
  m.addItem(i => i.setTitle(T("设置", "Settings")).setIcon("settings").setSection("plugin").onClick(() => {
    const s = (plugin.app as unknown as { setting?: { open(): void; openTabById(id: string): void } }).setting;
    s?.open(); s?.openTabById(plugin.manifest.id);
  }));
  m.showAtPosition(at);
}
