// Stand-in for the "obsidian" package in tests (the real one only exists inside the app).
// Mostly only what files under test touch at load time. Setting / PluginSettingTab record what the settings page draws.
import { StateField } from "@codemirror/state";
export class Modal { constructor(..._a: unknown[]) {} }
export class Notice { constructor(..._a: unknown[]) {} }
export const Platform = { isMobile: false, isDesktop: true };
export class App {}
export const loadMermaid = async (): Promise<unknown> => undefined;
export const addIcon = (..._a: unknown[]) => {};
export class ItemView { contentEl = { addClass() {} }; constructor(readonly leaf: unknown) {} }

/** Something that accepts any call or property and hands back more of itself. */
export type Anything = ((...a: unknown[]) => Anything) & { [k: string]: Anything };
/** An element / component that accepts any call (enough to draw the settings page). */
export const anything = (name = ""): Anything => new Proxy(function () { /* stand-in */ }, {
  get: (_t, k) => (k === "then" || typeof k === "symbol" ? undefined : anything(k)),
  apply: (_t, _this, args: unknown[]) => {
    // addToggle(cb), addButton(cb) ...: run the builder with another stand-in
    if (name.startsWith("add")) for (const a of args) if (typeof a === "function") (a as (c: Anything) => void)(anything());
    return anything();
  },
}) as unknown as Anything;

/** Everything a Setting was given, newest last (cleared by tests). */
export const drawn: { name?: string; desc?: string; heading?: boolean }[] = [];
export class Setting {
  rec: { name?: string; desc?: string; heading?: boolean } = {};
  settingEl = anything(); controlEl = anything(); nameEl = anything(); descEl = anything();
  constructor(..._a: unknown[]) { drawn.push(this.rec); }
  setName(n: string) { this.rec.name = n; return this; }
  setDesc(d: string) { this.rec.desc = d; return this; }
  setHeading() { this.rec.heading = true; return this; }
  setClass() { return this; }
  setTooltip() { return this; }
  setDisabled() { return this; }
  then(cb: (s: Setting) => void) { cb(this); return this; }
}
for (const m of ["addToggle", "addButton", "addExtraButton", "addDropdown", "addText", "addTextArea", "addSlider", "addSearch", "addColorPicker", "addMomentFormat"])
  (Setting.prototype as unknown as Record<string, unknown>)[m] = function (this: Setting, cb?: (c: unknown) => void) { cb?.(anything()); return this; };

export let apiVersion = "1.8.7";
export const setApiVersion = (v: string) => { apiVersion = v; };
export const requireApiVersion = (v: string) => {
  const a = apiVersion.split(".").map(Number), b = v.split(".").map(Number);
  for (let i = 0; i < 3; i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0);
  return true;
};
export class PluginSettingTab {
  containerEl = anything();
  updated = 0;
  constructor(readonly app: unknown, readonly plugin: unknown) {}
  update() { this.updated++; }
}
export class Menu {
  constructor(..._a: unknown[]) {}
  addItem(_f: (i: unknown) => void) { return this; }
  addSeparator() { return this; }
  onHide(_f: () => void) { return this; }
  showAtPosition(_p: unknown) { return this; }
  showAtMouseEvent(_e: unknown) { return this; }
  hide() { return this; }
}
export function setTooltip(_el: unknown, _text: string, _o?: unknown) { /* none in tests */ }
export function displayTooltip(_el: unknown, _text: unknown, _o?: unknown) { /* none in tests */ }
/** The note an editor shows: tests set it with editorInfoField.init(() => ({ file })). */
export const editorInfoField = StateField.define<{ file: { name: string } | null } | null>({ create: () => null, update: v => v });
export class MarkdownView {}
/** Live Preview or source mode (the stand-in editor is always in Live Preview). */
export const editorLivePreviewField = StateField.define<boolean>({ create: () => true, update: v => v });
/** Web requests: tests replace the provider's transport (setPost in ai/providers/openai.ts); a real request is an error. */
export const requestUrl = () => { throw new Error("no network in tests"); };
export class TFile { path = ""; name = ""; basename = ""; }
export class TFolder { path = ""; name = ""; children: unknown[] = []; }
export class FileSystemAdapter { getBasePath() { return "/vault"; } }
export class FuzzySuggestModal<T> extends Modal {
  constructor(public app: unknown) { super(app); }
  setPlaceholder(_p: string) {}
  open() {}
  /** Only so that the type parameter is used. */
  chosen?: T;
}
export class SuggestModal<T> extends Modal {
  emptyStateText = "";
  constructor(public app: unknown) { super(app); }
  setPlaceholder(_p: string) {}
  open() {}
  /** Only so that the type parameter is used. */
  chosen?: T;
}
export const getAllTags = (c: { tags?: { tag: string }[] }) => (c.tags ?? []).map(t => t.tag);
export const getLinkpath = (link: string) => link.replace(/[#|].*$/, "");
export const setIcon = (_el: unknown, _name: string) => {};
export const normalizePath = (p: string) => p.replace(/\\/g, "/").replace(/\/+/g, "/").replace(/^\/|\/$/g, "");
export const stringifyYaml = (o: unknown) => JSON.stringify(o);
export const loadPdfJs = async () => ({});
