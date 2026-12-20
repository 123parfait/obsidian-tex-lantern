// The practice levels: the first-run welcome (do you know Markdown? then AI setup, both can be skipped), the practice
// note (where it lives, opening it, never a second copy, keeping an older note up to date), and the progress:
// typing in the note is checked after a short pause, a right answer turns the card green and the next level starts.
// The cards themselves are drawn in the note by editor/practice-cards.ts.
import { App, Editor, EventRef, MarkdownView, Notice, TFile, TFolder, WorkspaceLeaf, debounce, normalizePath } from "obsidian";
import { Check, addLevel, headingOf, levelLine, levelsFor, practiceArea, prepareNote, welcomeName, welcomeNames, welcomeText } from "../features/practice";
import { CardAction, CardHost, CardState, refreshCards } from "../editor/practice-cards";
import { WelcomeChoice, WelcomeModal } from "../ui/welcome-modal";
import { LANG, T } from "../i18n";
import { platform } from "../platform";
import type { CoachSettings } from "../settings/settings";

/** The right-sidebar level view of 0.3.x: closed wherever it is still open. */
const OLD_VIEW = "tex-lantern-levels";

export interface PracticeHost {
  app: App;
  settings: CoachSettings;
  saveNow(): Promise<void>;
  openAiSetup(done?: () => void): void;
  registerEvent(ref: EventRef): void;
  /** When an AI suggestion was last taken (the AI level checks this). */
  readonly aiAcceptedAt: number;
}

export class PracticeService implements CardHost {
  private feedback: Check = null;
  private passing = false;
  private startedAt = Date.now();
  constructor(private host: PracticeHost) {}

  /** The levels on this device (no AI level on phones and tablets). */
  get levels() { return levelsFor(platform.cli); }
  private get progress() { return this.host.settings.practice; }
  private get zh() { return LANG === "zh"; }

  /** Start checking what is typed in the practice note. */
  start() {
    this.host.registerEvent(this.host.app.workspace.on("editor-change", (editor, info) => {
      if (this.isPracticeFile(info.file)) this.onEdit(editor.getValue());
    }));
  }

  private nextTimer: number | null = null;
  /** Plugin off: no check or level change still waiting. */
  stop() {
    this.onEdit.cancel();
    if (this.nextTimer !== null) window.clearTimeout(this.nextTimer);
    this.nextTimer = null;
  }

  isPracticeFile(f: TFile | null | undefined): boolean { return !!f && welcomeNames.includes(f.name); }

  card(): CardState {
    const s = this.host.settings;
    return { levels: this.levels, level: this.progress.level, done: this.progress.done, feedback: this.feedback, passing: this.passing, aiReady: !!(s.aiReady && s.aiConsent) };
  }

  act(a: CardAction) {
    const n = this.progress.level;
    if (a === "back" && n > 1) void this.go(n - 1);
    else if (a === "skip") void this.go(n + 1);
    else if (a === "ai") this.host.openAiSetup(() => refreshCards());
    else if (a === "again") void this.restart();
    else if (a === "later" || a === "finish") {
      this.practiceEditor()?.leaf.detach();
      const key = platform.touch ? "" : ` (${platform.formatKey("Mod-P")})`;
      if (a === "later") new Notice(T(`想接着练的时候，在命令面板${key}搜「闯关」。`, `To go on later, search “levels” in the command palette${key}.`), 8000);
    }
  }

  /** Typing in the practice note: check the current level's area after a short pause. */
  private onEdit = debounce((note: string) => {
    const lv = this.progress.level - 1;
    if (lv < 0 || lv >= this.levels.length || this.passing) return;
    const area = practiceArea(note, lv);
    if (area === null) return;
    const r = this.levels[lv].check(area, this.zh, { aiUsed: this.host.aiAcceptedAt > this.startedAt });
    if (r?.ok) { void this.pass(lv); return; }
    if (JSON.stringify(r) === JSON.stringify(this.feedback)) return;
    this.feedback = r;
    refreshCards();
  }, 700, true);

  private async pass(lv: number) {
    const s = this.host.settings, level = this.levels[lv];
    this.passing = true;
    if (!this.progress.done.includes(level.id)) this.progress.done.push(level.id);
    // A skill shown in a level is learned: its everyday hints fade sooner
    for (const id of level.rules) s.learned[id] = Math.max(s.learned[id] ?? 0, Math.ceil(s.fadeAfter / 2));
    await this.host.saveNow();
    refreshCards();
    const p = this.practiceEditor();
    if (p) leaveTable(p.leaf); // the moment it is right, not after the next level shows
    this.nextTimer = window.setTimeout(() => { this.nextTimer = null; this.passing = false; void this.go(lv + 2); }, 1200);
  }

  /** Go to level n (1..N), or the graduation card (N+1): its heading is added to the note and the cursor goes there. */
  async go(n: number) {
    this.progress.level = Math.max(1, Math.min(n, this.levels.length + 1));
    this.feedback = null;
    this.passing = false;
    this.startedAt = Date.now();
    await this.host.saveNow();
    refreshCards();
    this.focus();
  }

  /** The open practice note, if any. */
  private practiceEditor(): { leaf: WorkspaceLeaf; editor: Editor } | null {
    const leaf = this.host.app.workspace.getLeavesOfType("markdown").find(l => this.isPracticeFile((l.view as MarkdownView).file));
    return leaf ? { leaf, editor: (leaf.view as MarkdownView).editor } : null;
  }

  /** Put the cursor on an empty line under the current level (adding its heading and the line when needed). */
  private focus() {
    const p = this.practiceEditor();
    if (!p) return;
    const { leaf, editor } = p, lv = this.progress.level - 1;
    this.host.app.workspace.setActiveLeaf(leaf, { focus: true });
    if (lv >= this.levels.length) { // graduated: show the card at the end
      const end = editor.lastLine();
      editor.setCursor({ line: end, ch: editor.getLine(end).length });
      editor.scrollIntoView({ from: { line: end, ch: 0 }, to: { line: end, ch: 0 } }, true);
      return;
    }
    const add = addLevel(editor.getValue(), lv, this.zh, this.levels);
    if (add) editor.replaceRange(add.text, editor.offsetToPos(add.at), editor.offsetToPos(add.to));
    const head = levelLine(editor.getValue(), lv);
    if (head < 0) return;
    // The area runs to the next level heading; the cursor goes on the line after what is written there
    let last = head;
    for (let k = head + 1; k <= editor.lastLine() && headingOf(editor.getLine(k)) < 0; k++) if (editor.getLine(k).trim()) last = k;
    const line = last + 1;
    if (line > editor.lastLine() || editor.getLine(line).trim() !== "")
      editor.replaceRange("\n", { line: last, ch: editor.getLine(last).length });
    editor.setCursor({ line, ch: 0 });
    editor.focus();
    leaveTable(leaf);
    editor.scrollIntoView({ from: { line: Math.max(0, head - 1), ch: 0 }, to: { line: line + 3, ch: 0 } }, true);
  }

  /** Folder for the practice note: the setting, or Obsidian's own "new note" location when it is empty. */
  folder(): string {
    const f = this.host.settings.practiceFolder.trim().replace(/^\/+|\/+$/g, "");
    return f || this.host.app.fileManager.getNewFileParent("").path.replace(/^\/$/, "");
  }

  /** The practice note: found in the folder (either language), elsewhere (moved here when asked or in the root), or new. */
  private async noteFile(moveHere: boolean): Promise<TFile> {
    const app = this.host.app, vault = app.vault;
    const folder = this.folder();
    const at = (name: string) => normalizePath(folder ? `${folder}/${name}` : name);
    const here = welcomeNames.map(n => vault.getAbstractFileByPath(at(n))).find((f): f is TFile => f instanceof TFile);
    if (here) return here;
    // Made earlier somewhere else (older versions put it in the vault root): move it, keep the user's edits
    const old = vault.getMarkdownFiles().find(f => welcomeNames.includes(f.name));
    if (old && !moveHere && old.parent && !old.parent.isRoot()) return old;
    if (folder && !(vault.getAbstractFileByPath(folder) instanceof TFolder)) await vault.createFolder(folder);
    if (!old) return vault.create(at(welcomeName()), welcomeText());
    if (old.path !== at(old.name)) await app.fileManager.renameFile(old, at(old.name));
    return old;
  }

  /** Open the practice note at the level you are on (never a second copy). */
  async open(moveHere = false) {
    const app = this.host.app;
    app.workspace.detachLeavesOfType(OLD_VIEW);
    if (this.progress.level < 1) { this.progress.level = 1; await this.host.saveNow(); }
    const file = await this.noteFile(moveHere);
    // Today's headings, only the levels reached so far (an older note listed them all), what was written stays
    const text = await app.vault.read(file);
    const ready = prepareNote(text, this.progress.level - 1, !/^## Level \d/m.test(text), this.levels);
    if (ready !== text) await app.vault.modify(file, ready);
    const open = app.workspace.getLeavesOfType("markdown").find(l => (l.view as MarkdownView).file === file);
    const leaf = open ?? app.workspace.getLeaf(true);
    if (!open) await leaf.openFile(file);
    this.feedback = null;
    this.startedAt = Date.now();
    refreshCards();
    this.focus();
  }

  /** Start over: level 1 and a fresh note. */
  async restart() {
    this.host.settings.practice = { level: 1, done: [] };
    await this.host.saveNow();
    const file = await this.noteFile(false);
    await this.host.app.vault.modify(file, welcomeText());
    await this.open();
  }

  /** First run: "do you know Markdown?", then AI setup (desktop), then the practice note for those who want it. */
  firstRun() {
    const s = this.host.settings;
    this.host.app.workspace.detachLeavesOfType(OLD_VIEW);
    // levelsShown is new in 0.2.0: people who saw the old practice note still get the levels once
    if (s.levelsShown) return;
    // No AI step at the start (user 12-19): what works locally comes first; the AI window opens the first time you
    // press Tab on ;; with AI off, or from the settings
    const aiNext = false;
    new WelcomeModal(this.host.app, aiNext, c => void this.chose(c, aiNext)).open();
  }

  private async chose(c: WelcomeChoice, aiNext: boolean) {
    const s = this.host.settings;
    s.onboarded = true;
    s.levelsShown = true;
    if (c === "know") {
      // Knows Markdown: fewer hints, and the basics count as learned (their explanations go after a few uses)
      if (s.fadeAfter > 3 || s.fadeAfter === 0) s.fadeAfter = 3;
      for (const L of this.levels) if (L.stage === "basic") for (const id of L.rules) s.learned[id] = Math.max(s.learned[id] ?? 0, s.fadeAfter);
    }
    await this.host.saveNow();
    if (c === "closed") return; // closing the window skips everything (all of it is in the settings)
    const next = () => { if (c === "learn") void this.open(); };
    if (aiNext) this.host.openAiSetup(next);
    else next();
  }
}

/**
 * A table you just wrote is edited in its own little cell editor inside the note's editor: the keyboard stays there
 * even when the note's cursor moves, and focusing the note does nothing (it counts as focused already), so the next
 * level's words went into the old table (user 12-19, twice). The keys go to the note's own text, checked again two
 * frames later (the table may take them back as it redraws), at most three times.
 */
export function leaveTable(leaf: WorkspaceLeaf, tries = 3) {
  const cm = (leaf.view as unknown as { editor?: { cm?: { contentDOM: HTMLElement } } }).editor?.cm;
  const doc = leaf.view.containerEl.ownerDocument, win = doc.defaultView ?? window;
  const inTable = () => { const el = doc.activeElement as HTMLElement | null; return !!el && leaf.view.containerEl.contains(el) && !!el.closest(".cm-table-widget, .table-cell-wrapper, table"); };
  if (inTable()) {
    (doc.activeElement as HTMLElement).blur();
    cm?.contentDOM.focus({ preventScroll: true });
  }
  if (tries > 1) win.requestAnimationFrame(() => win.requestAnimationFrame(() => { if (inTable()) leaveTable(leaf, tries - 1); }));
}
