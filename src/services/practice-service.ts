// The practice note and the level cards: where the note lives, opening it (never a second copy), keeping an older
// note up to date with today's levels, and the first-run flow (AI setup first, can be skipped, then the practice note).
import { App, MarkdownView, TFile, TFolder, normalizePath } from "obsidian";
import { levelsFor, updatePracticeNote, welcomeName, welcomeNames, welcomeText } from "../features/practice";
import { LEVEL_VIEW } from "../features/practice/view";
import { platform } from "../platform";
import type { CoachSettings } from "../settings/settings";

export interface PracticeHost {
  app: App;
  settings: CoachSettings;
  saveData(data: unknown): Promise<void>;
  openAiSetup(done?: () => void): void;
}

export class PracticeService {
  constructor(private host: PracticeHost) {}

  /** Folder for the practice note: the setting, or Obsidian's own "new note" location when it is empty. */
  folder(): string {
    const f = this.host.settings.practiceFolder.trim().replace(/^\/+|\/+$/g, "");
    return f || this.host.app.fileManager.getNewFileParent("").path.replace(/^\/$/, "");
  }

  /**
   * Open the practice note (never a second copy). If it exists elsewhere it is opened where it is — except in the
   * vault root (where older versions put it) or when moveHere is set (settings button), then it moves to the folder.
   */
  async open(moveHere = false) {
    const app = this.host.app, vault = app.vault;
    const folder = this.folder();
    const at = (name: string) => normalizePath(folder ? `${folder}/${name}` : name);
    // Already in the folder, in either language?
    let file = welcomeNames.map(n => vault.getAbstractFileByPath(at(n))).find((f): f is TFile => f instanceof TFile);
    if (!file) {
      // Made earlier somewhere else (older versions put it in the vault root): move it, keep the user's edits
      const old = vault.getMarkdownFiles().find(f => welcomeNames.includes(f.name));
      if (old && !moveHere && old.parent && !old.parent.isRoot()) file = old;
      else {
        if (folder && !(vault.getAbstractFileByPath(folder) instanceof TFolder)) await vault.createFolder(folder);
        if (old) { if (old.path !== at(old.name)) await app.fileManager.renameFile(old, at(old.name)); file = old; }
        else file = await vault.create(at(welcomeName()), welcomeText());
      }
    }
    // A note from an older version gets today's level headings (and the new levels), keeping what was written
    const text = await vault.read(file);
    const updated = updatePracticeNote(text, !/^## Level \d/m.test(text), levelsFor(platform.ai));
    if (updated !== text) await vault.modify(file, updated);
    // Note on the left (reuse its tab if open), level cards on the right
    const open = app.workspace.getLeavesOfType("markdown").find(l => (l.view as MarkdownView).file === file);
    const leaf = open ?? app.workspace.getLeaf(true);
    if (!open) await leaf.openFile(file);
    app.workspace.setActiveLeaf(leaf, { focus: true });
    await this.openLevels();
  }

  isPracticeFile(f: TFile | null | undefined): boolean { return !!f && welcomeNames.includes(f.name); }

  /** Show the level cards in the right sidebar. */
  async openLevels() {
    const ws = this.host.app.workspace;
    let leaf = ws.getLeavesOfType(LEVEL_VIEW)[0];
    if (!leaf) {
      leaf = ws.getRightLeaf(false) ?? ws.getLeaf("split");
      await leaf.setViewState({ type: LEVEL_VIEW, active: true });
    }
    void ws.revealLeaf(leaf);
  }

  /** First run: set up AI first (can be skipped), then the practice note. */
  async firstRun() {
    const s = this.host.settings;
    const practice = async () => {
      // levelsShown is new in 0.2.0: people who saw the old practice note still get the levels once
      if (s.levelsShown) return;
      s.onboarded = true;
      s.levelsShown = true;
      await this.host.saveData(s);
      await this.open();
    };
    if (!s.aiSetupDone && platform.ai) this.host.openAiSetup(() => void practice());
    else await practice();
  }
}
