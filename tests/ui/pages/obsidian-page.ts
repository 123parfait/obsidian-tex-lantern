// "obsidian" for running the whole plugin in a page: the test stand-in plus a Plugin class and a fake app.
export * from "../../obsidian-stub";
export class Modal {
  app: any; modalEl: HTMLElement; contentEl: HTMLElement; titleEl: HTMLElement; containerEl: HTMLElement;
  scope: any = { keys: [] as any[], register(mods: string[], key: string, fn: (e: KeyboardEvent) => unknown) { this.keys.push({ mods, key, fn }); } };
  constructor(app: any) { this.app = app; this.containerEl = document.createElement("div"); this.containerEl.className = "modal-container";
    const bg = this.containerEl.createDiv({ cls: "modal-bg" }); void bg; this.modalEl = this.containerEl.createDiv({ cls: "modal" });
    this.modalEl.createDiv({ cls: "modal-close-button", text: "✕" }); this.titleEl = this.modalEl.createDiv({ cls: "modal-title" }); this.contentEl = this.modalEl.createDiv({ cls: "modal-content" });
    // Obsidian closes the top modal on Esc wherever the focus is (the key still goes on to the focused element)
    window.addEventListener("keydown", e => { const m = (window as any).__modals?.at(-1); if (e.key === "Escape" && m === this && document.body.contains(this.containerEl)) (this as any).close(); }, true);
    // Obsidian's Scope: a key registered on the modal runs before anything else
    this.modalEl.addEventListener("keydown", e => { for (const k of this.scope.keys) { const mod = (k.mods as string[]).includes("Mod"), sh = (k.mods as string[]).includes("Shift");
      if (k.key === e.key && mod === (e.ctrlKey || e.metaKey) && sh === e.shiftKey) { k.fn(e); e.stopPropagation(); return; } } }, true); }
  onOpen(): void {} onClose(): void {}
  open() { document.body.appendChild(this.containerEl); ((window as any).__modals ??= []).push(this); (this as any).onOpen?.(); }
  close() { this.containerEl.remove(); (this as any).onClose?.(); }
  setTitle(t: string) { this.titleEl.textContent = t; return this; }
}
export class Notice { constructor(m: any) { ((window as any).__notices ??= []).push(typeof m === "string" ? m : m?.textContent ?? String(m)); } setMessage() { return this; } hide() {} }
const noop = () => {};
const files: Record<string, string> = {};
(window as any).__files = files;
export const fakeObsidianApp: any = {
  workspace: { containerEl: document.documentElement, iterateAllLeaves: () => {}, on: () => ({}), onLayoutReady: (cb: () => void) => setTimeout(cb, 0), getLeavesOfType: () => [], getLeaf: () => ({ openFile: async () => {}, view: {} }), detachLeavesOfType: noop, updateOptions: noop, setActiveLeaf: noop, getActiveFile: () => null, getActiveViewOfType: () => null, activeEditor: null },
  vault: { configDir: ".obsidian", on: () => ({}), getAbstractFileByPath: () => null, getMarkdownFiles: () => [], getFiles: () => [], cachedRead: async () => "", read: async () => "", modify: async () => {}, create: async () => ({}), createFolder: async () => ({}),
    adapter: { exists: async (p: string) => p in files, read: async (p: string) => files[p] ?? "", write: async (p: string, t: string) => { files[p] = t; }, mkdir: async () => {}, remove: async (p: string) => { delete files[p]; }, getBasePath: () => "/vault" } },
  metadataCache: { resolvedLinks: {}, getFirstLinkpathDest: () => null, getFileCache: () => null, on: () => ({}) },
  commands: { executeCommandById: noop },
  setting: { open: noop, openTabById: noop },
};
export class Plugin {
  app = fakeObsidianApp;
  manifest = { id: "tex-lantern", dir: ".obsidian/plugins/tex-lantern", version: "0.5.2" };
  extensions: unknown[] = []; commands: any[] = []; data: any = (window as any).__data ?? null;
  constructor(app?: unknown, manifest?: any) { if (app) this.app = app; if (manifest) this.manifest = manifest; }
  registerEditorExtension(e: unknown) { this.extensions.push(e); }
  registerMarkdownPostProcessor(f: unknown) { ((window as any).__post ??= []).push(f); return f; }
  registerObsidianProtocolHandler() {} registerEvent() {} registerInterval(n: number) { return n; } registerDomEvent(el: any, ev: string, cb: any, o?: any) { el.addEventListener(ev, cb, o); }
  addCommand(c: any) { this.commands.push(c); return c; } addSettingTab(t: any) { (window as any).__tab = t; } addRibbonIcon() { return document.createElement("div"); }
  addStatusBarItem() { const d = document.createElement("div"); (document.querySelector(".status-bar") ?? document.body).appendChild(d); return d; }
  async loadData() { return this.data; } async saveData(d: unknown) { this.data = d; }
  register() {}
  registerView(type: string, make: (leaf: any) => any) { ((window as any).__viewMakers ??= {})[type] = make; }
}
// The few pictures our touch buttons use, drawn like Obsidian's (Lucide); any other name draws nothing
const SHAPES: Record<string, string> = { "trash-2": '<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M10 11v6M14 11v6"/>', ellipsis: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>', x: '<path d="M18 6 6 18M6 6l12 12"/>', "arrow-up": '<path d="m5 12 7-7 7 7M12 19V5"/>',
  square: '<rect width="14" height="14" x="5" y="5" rx="2"/>', "panel-right": '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M15 3v18"/>', "panel-bottom": '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 15h18"/>',
  pin: '<path d="M12 17v5M9 10.8a2 2 0 0 1-1.1 1.8l-1.8.9A2 2 0 0 0 5 15.2V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.8a2 2 0 0 0-1.1-1.8l-1.8-.9A2 2 0 0 1 15 10.8V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>',
  "file-text": '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7ZM14 2v5h6M16 13H8M16 17H8M10 9H8"/>', "message-circle": '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
  gauge: '<path d="m12 14 4-4M3.34 19a10 10 0 1 1 17.32 0"/>', "refresh-cw": '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8M21 3v5h-5M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16M8 16H3v5"/>',
  "chevron-right": '<path d="m9 18 6-6-6-6"/>', "chevron-down": '<path d="m6 9 6 6 6-6"/>', "arrow-up-right": '<path d="M7 7h10v10M7 17 17 7"/>',
  paperclip: '<path d="m16 6-8.4 8.6a2 2 0 0 0 2.8 2.8l8.4-8.6a4 4 0 1 0-5.6-5.6l-8.4 8.5a6 6 0 1 0 8.5 8.5l8.4-8.5"/>' };
export const setIcon = (el: HTMLElement, name: string) => { if (SHAPES[name]) el.innerHTML = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${SHAPES[name]}</svg>`; };
export const normalizePath = (p: string) => p;
export const debounce = (fn: (...a: any[]) => void, ms: number) => { let t: any; const f: any = (...a: any[]) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; f.cancel = () => clearTimeout(t); return f; };
export class Component { load() {} unload() {} addChild(c: unknown) { return c; } register() {} }
export const MarkdownRenderer = { render: async (_a: unknown, md: string, el: HTMLElement) => { const f = (window as any).__md; if (f) f(md, el); else el.textContent = md; } };
export const icons: Record<string, string> = {};
export const addIcon = (id: string, svg: string) => { icons[id] = svg; };
export class ItemView {
  leaf: any; app: any; containerEl: HTMLElement; contentEl: HTMLElement; private ints: number[] = [];
  constructor(leaf: any) { this.leaf = leaf; this.app = fakeObsidianApp; this.containerEl = document.createElement("div"); this.containerEl.className = "workspace-leaf-content"; this.contentEl = this.containerEl.createDiv({ cls: "view-content" }); }
  registerInterval(n: number) { this.ints.push(n); return n; } register() {} registerEvent() {} registerDomEvent() {}
  async setState() {} getState() { return {}; } onPaneMenu() {} addAction() { return document.createElement("div"); }
  stopAll() { this.ints.forEach(n => clearInterval(n)); }
}
export class WorkspaceLeaf {} export class TAbstractFile {} export class TFolder {}
export const moment = () => ({ format: () => "" });
export const getLanguage = () => "zh";
// (MathJax itself, as in Obsidian, once lab.mathjax() has loaded it)
export const renderMath = (tex: string, display: boolean) => { const mj = (window as any).MathJax; if (mj?.tex2chtml) return mj.tex2chtml(tex, { display }) as HTMLElement; const s = document.createElement(display ? "div" : "span"); s.className = "math"; s.textContent = tex; return s; };
export const finishRenderMath = async () => { const mj = (window as any).MathJax; if (mj?.startup?.document) { mj.startup.document.clear(); mj.startup.document.updateDocument(); } };
export const loadMathJax = async () => {};
// A Setting that draws real elements (for screenshots of the settings page and windows)
const chain = (el: HTMLElement, extra: Record<string, any> = {}) => {
  const c: any = new Proxy({ ...extra }, { get: (t, k) => k in t ? t[k] : k === "then" ? undefined : k.toString().endsWith("El") ? el : () => c });
  return c;
};
export class Setting {
  settingEl: HTMLElement; infoEl: HTMLElement; nameEl: HTMLElement; descEl: HTMLElement; controlEl: HTMLElement;
  constructor(container: HTMLElement) {
    this.settingEl = (container?.createDiv ? container : document.body).createDiv({ cls: "setting-item" });
    this.infoEl = this.settingEl.createDiv({ cls: "setting-item-info" }); this.nameEl = this.infoEl.createDiv({ cls: "setting-item-name" }); this.descEl = this.infoEl.createDiv({ cls: "setting-item-description" });
    this.controlEl = this.settingEl.createDiv({ cls: "setting-item-control" });
  }
  setName(n: any) { if (typeof n === "string") this.nameEl.textContent = n; else this.nameEl.append(n); return this; }
  setDesc(d: any) { if (typeof d === "string") this.descEl.textContent = d; else this.descEl.append(d); return this; }
  setHeading() { this.settingEl.addClass("setting-item-heading"); return this; }
  setClass(c: string) { this.settingEl.addClass(c); return this; }
  setTooltip() { return this; } setDisabled() { return this; } then(cb: (s: Setting) => void) { cb(this); return this; }
  addToggle(cb: any) { const el = this.controlEl.createDiv({ cls: "checkbox-container" }); const c = chain(el, { toggleEl: el, setValue(v: boolean) { el.toggleClass("is-enabled", !!v); return c; }, onChange() { return c; } }); cb?.(c); return this; }
  addButton(cb: any) { const el = this.controlEl.createEl("button"); const c = chain(el, { buttonEl: el, setButtonText(t: string) { el.textContent = t; return c; }, setCta() { el.addClass("mod-cta"); return c; }, setWarning() { el.addClass("mod-warning"); return c; }, onClick(f: any) { el.onclick = f; return c; } }); cb?.(c); return this; }
  addExtraButton(cb: any) { const el = this.controlEl.createDiv({ cls: "clickable-icon", text: "⋯" }); const c = chain(el, { extraSettingsEl: el, onClick() { return c; } }); cb?.(c); return this; }
  addDropdown(cb: any) { const el = this.controlEl.createEl("select", { cls: "dropdown" }) as HTMLSelectElement; const c = chain(el, { selectEl: el, addOption(v: string, t: string) { const o = el.createEl("option", { text: t }) as HTMLOptionElement; o.value = v; return c; }, addOptions(o: Record<string, string>) { for (const k in o) c.addOption(k, o[k]); return c; }, setValue(v: string) { el.value = v; return c; }, getValue: () => el.value, onChange() { return c; } }); cb?.(c); return this; }
  addText(cb: any) { const el = this.controlEl.createEl("input") as HTMLInputElement; const c = chain(el, { inputEl: el, setValue(v: string) { el.value = v ?? ""; return c; }, setPlaceholder(v: string) { el.placeholder = v; return c; }, getValue: () => el.value, onChange() { return c; } }); cb?.(c); return this; }
  addTextArea(cb: any) { const el = this.controlEl.createEl("textarea") as HTMLTextAreaElement; const c = chain(el, { inputEl: el, setValue(v: string) { el.value = v ?? ""; return c; }, setPlaceholder(v: string) { el.placeholder = v; return c; }, getValue: () => el.value, onChange() { return c; } }); cb?.(c); return this; }
  addSlider(cb: any) { const el = this.controlEl.createEl("input") as HTMLInputElement; el.type = "range"; const c = chain(el, { sliderEl: el, setValue(v: number) { el.value = String(v); return c; }, setLimits() { return c; }, setDynamicTooltip() { return c; }, onChange() { return c; } }); cb?.(c); return this; }
  addSearch(cb: any) { return this.addText(cb); }
}
export class PluginSettingTab { containerEl: HTMLElement; constructor(readonly app: unknown, readonly plugin: unknown) { this.containerEl = document.createElement("div"); this.containerEl.className = "vertical-tab-content"; } }

export class Menu {
  items: { title: string; cb: () => void; checked: boolean }[] = [];
  hides: (() => void)[] = [];
  el: HTMLElement | null = null;
  at = -1;
  key = (e: KeyboardEvent) => {
    // like Obsidian's own menu: it takes the keys while it is open (a scope), ↑ ↓ Enter Esc
    if (!this.el) return;
    const n = this.items.length;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { this.at = (this.at + (e.key === "ArrowDown" ? 1 : n - 1) + n) % n; this.draw(); }
    else if (e.key === "Enter") { const it = this.items[this.at]; this.hide(); it?.cb(); }
    else if (e.key === "Escape") this.hide();
    else return;
    e.preventDefault(); e.stopPropagation();
  };
  addItem(f: (i: any) => void) { const it: any = { title: "", cb: () => {}, checked: false }; const api: any = { setTitle: (t: string) => { it.title = t; return api; }, setIcon: () => api, setChecked: (c: boolean) => { it.checked = !!c; return api; }, setSection: () => api, setWarning: () => api, setDisabled: (d: boolean) => { it.off = d; return api; }, onClick: (cb: () => void) => { it.cb = cb; return api; } }; f(api); this.items.push(it); return this; }
  addSeparator() { this.items.push({ title: "—", cb: () => {}, checked: false }); return this; }
  onHide(f: () => void) { this.hides.push(f); return this; }
  draw() { if (!this.el) return; this.el.querySelectorAll(".menu-item").forEach((d, i) => d.classList.toggle("selected", i === this.at)); }
  showAtPosition(p: { x: number; y: number }) {
    document.querySelector(".menu")?.remove();
    const m = document.body.createDiv({ cls: "menu" }); m.style.cssText = `position:fixed;left:${p.x}px;top:${p.y}px`;
    this.el = m;
    this.items.forEach(it => { const d = m.createDiv({ cls: "menu-item" + (it.checked ? " mod-checked" : "") + (it.off ? " is-disabled" : ""), text: (it.checked ? "✓ " : "") + (typeof it.title === "string" ? it.title : "") }); if (typeof it.title !== "string") d.append(it.title); d.addEventListener("mousedown", e => e.preventDefault()); d.addEventListener("click", () => { this.hide(); it.cb(); }); });
    this.at = Math.max(0, this.items.findIndex(it => it.checked));
    this.draw();
    window.addEventListener("keydown", this.key, true);
    // like Obsidian's own: a press beside it closes it, and so does letting go of one (user 12-28, 12-29: a menu opened on the press was gone at once)
    window.setTimeout(() => { if (this.el) for (const e of ["mousedown", "click"] as const) window.addEventListener(e, this.away, true); }, 0);
  }
  away = (e: MouseEvent) => { if (this.el && !this.el.contains(e.target as Node)) this.hide(); };
  hide() {
    if (!this.el) return;
    this.el.remove(); this.el = null;
    window.removeEventListener("keydown", this.key, true);
    for (const e of ["mousedown", "click"] as const) window.removeEventListener(e, this.away, true);
    for (const f of this.hides) f();
  }
  showAtMouseEvent(e: MouseEvent) { this.showAtPosition({ x: e.clientX, y: e.clientY }); }
}
export const displayTooltip = (..._: unknown[]) => {};
export function setTooltip(el: HTMLElement, text: string, _o?: unknown) { el.setAttribute("aria-label", text); }
export const getAllTags = (c: { tags?: { tag: string }[] }) => (c.tags ?? []).map(t => t.tag);
/** A working list modal: the input filters, a click chooses (harness only). */
export class SuggestModal<T> extends Modal {
  emptyStateText = ""; inputEl: HTMLInputElement; resultEl: HTMLElement; instr: HTMLElement;
  constructor(app: any) { super(app); this.modalEl.addClass("prompt"); this.inputEl = this.modalEl.createEl("input", { cls: "prompt-input" }); this.resultEl = this.modalEl.createDiv({ cls: "prompt-results" }); this.instr = this.modalEl.createDiv({ cls: "prompt-instructions" });
    this.inputEl.addEventListener("input", () => this.fill()); }
  setPlaceholder(p: string) { this.inputEl.placeholder = p; }
  setInstructions(list: { command: string; purpose: string }[]) { this.instr.empty(); for (const i of list) { const d = this.instr.createDiv({ cls: "prompt-instruction" }); d.createSpan({ cls: "prompt-instruction-command", text: i.command }); d.createSpan({ text: " " + i.purpose }); } }
  getSuggestions(_q: string): T[] { return []; }
  renderSuggestion(_v: T, _el: HTMLElement) {}
  onChooseSuggestion(_v: T, _e?: unknown) {}
  fill() { this.resultEl.empty(); const rows = this.getSuggestions(this.inputEl.value); if (!rows.length) this.resultEl.createDiv({ cls: "suggestion-empty", text: this.emptyStateText });
    for (const r of rows) { const el = this.resultEl.createDiv({ cls: "suggestion-item" }); this.renderSuggestion(r, el); el.addEventListener("click", () => { this.close(); this.onChooseSuggestion(r); }); } }
  open() { super.open(); this.fill(); this.inputEl.focus(); }
}
export class MarkdownRenderChild { constructor(public containerEl: HTMLElement) {} onload() {} onunload() {} }
export const loadMermaid = async () => undefined;
export const stripHeadingForLink = (h: string) => h.replace(/[#|^\\:]|%%|\[\[|\]\]/g, " ").replace(/\s+/g, " ").trim();
