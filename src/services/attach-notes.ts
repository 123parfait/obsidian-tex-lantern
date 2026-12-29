// Notes of the vault put on one follow-up (user, 12-18): chosen in Obsidian's own file list (📎 or typing [[),
// dragged in from the file list, or one of the notes the current note links to (offered as "+ name"). A note in a
// folder where AI is off is never read; its properties never go (context/attached.ts).
import { App, FuzzySuggestModal, Menu, TFile, getAllTags } from "obsidian";
import { Attached, attachText, fileKind } from "../context/attached";
import { aiOffFor } from "../context/privacy";
import { T } from "../i18n";
import { type NoteFacts, type Related, rankRelated, worthReading } from "../context/related";
import { RelatedModal } from "../ui/related-modal";

/** What a discussion box needs of the vault. A string back = why it cannot go (said under the line). */
export interface NotesHost {
  /** Obsidian's own list of notes: the chosen one comes back read. */
  pickNote(done: (a: Attached | string) => void): void;
  /** 📎: a small menu, a note of the vault (Obsidian's own list) or a file of the computer (`fromComputer`). */
  menu(at: MouseEvent, fromComputer: () => void, done: (a: Attached | string) => void, related?: () => void): void;
  /** 相关笔记: found on this computer for the note at `from` and these words; the chosen one comes back read. */
  related(from: string, words: string, done: (a: Attached | string) => void): void;
  /** A note named by a link ("[[name]]", a path, or an obsidian:// address from a drag), read. null = no such note. */
  readLink(link: string, from: string): Promise<Attached | string | null>;
  /** The notes the note at `from` links to (at most `n`), to offer as "+ name". */
  linked(from: string, n: number): { path: string; name: string }[];
}

class NotePicker extends FuzzySuggestModal<TFile> {
  constructor(app: App, private chosen: (f: TFile) => void) {
    super(app);
    this.setPlaceholder(T("选一篇笔记，跟这次追问一起发", "Choose a note to send with this question"));
  }
  getItems(): TFile[] { return this.app.vault.getFiles().filter(f => fileKind(f.name) === "text"); }
  getItemText(f: TFile): string { return f.path; }
  onChooseItem(f: TFile): void { this.chosen(f); }
}

/** The note `link` points at: an obsidian:// address (file=…), "[[name|shown]]", or a plain path or name. */
export function linkTarget(link: string): string {
  const s = link.trim();
  const url = /^obsidian:\/\/open\?(.*)$/.exec(s);
  if (url) return new URLSearchParams(url[1]).get("file") ?? "";
  const wiki = /^!?\[\[([^\]|#]+)(?:[#|][^\]]*)?\]\]$/.exec(s);
  return (wiki ? wiki[1] : s).trim();
}

/** The file a link, a path or an address from a drag points at. */
function fileOf(app: App, link: string, from: string): TFile | null {
  const target = linkTarget(link);
  if (!target) return null;
  const direct = app.vault.getAbstractFileByPath(target) ?? app.vault.getAbstractFileByPath(target + ".md");
  return direct instanceof TFile ? direct : app.metadataCache.getFirstLinkpathDest(target, from);
}
/** The same as the shortest link from this note, ready to stand in a question. */
export function linkOf(app: App, address: string, from: string): string | null {
  const f = fileOf(app, address, from);
  return f && `[[${app.metadataCache.fileToLinktext(f, from)}]]`;
}

export function notesHost(app: App, aiOff: () => readonly string[]): NotesHost {
  const read = async (f: TFile): Promise<Attached | string> => {
    if (aiOff().length && aiOffFor(f.path, aiOff())) return T("这篇笔记所在的文件夹关了 AI，不能带", "AI is off in this note's folder: it cannot go");
    if (fileKind(f.name) !== "text") return T("只能带笔记和文字文件（PDF、Word 还不能带）", "Only notes and text files can go (not PDF or Word yet)");
    return attachText(f.name, await app.vault.cachedRead(f), f.path);
  };
  const find = (link: string, from: string) => fileOf(app, link, from);
  const pickNote = (done: (a: Attached | string) => void) => new NotePicker(app, f => { void read(f).then(done); }).open();
  return {
    pickNote,
    menu: (at, fromComputer, done, related) => {
      const m = new Menu();
      if (related) m.addItem(i => i.setTitle(T("相关笔记（本机查找）…", "Related notes (found here)…")).setIcon("search").onClick(related));
      m.addItem(i => i.setTitle(T("库里的笔记…", "A note of the vault…")).setIcon("file-text").onClick(() => pickNote(done)));
      m.addItem(i => i.setTitle(T("电脑上的文字文件或图片…", "A text file or picture of this computer…")).setIcon("folder-open").onClick(fromComputer));
      m.showAtMouseEvent(at);
    },
    related: (from, words, done) => {
      // Looked for only now (nothing is kept or watched): what Obsidian knows of each note, then a few bodies read
      const facts = (f: TFile): NoteFacts => {
        const c = app.metadataCache.getFileCache(f), fm = c?.frontmatter as { aliases?: unknown; alias?: unknown } | undefined;
        const al = fm?.aliases ?? fm?.alias, aliases = Array.isArray(al) ? al.map(String) : typeof al === "string" ? [al] : [];
        return { path: f.path, name: f.basename, aliases, tags: c ? getAllTags(c) ?? [] : [], headings: (c?.headings ?? []).map(h => h.heading),
          links: Object.keys(app.metadataCache.resolvedLinks[f.path] ?? {}), mtime: f.stat?.mtime };
      };
      const off = aiOff(), all = app.vault.getMarkdownFiles().filter(f => !off.length || !aiOffFor(f.path, off));
      const meFile = app.vault.getAbstractFileByPath(from), me = meFile instanceof TFile ? facts(meFile) : null, others = all.filter(f => f.path !== from).map(facts);
      const rows = (async (): Promise<Related[]> => {
        const bodies = new Map<string, string>();
        for (const path of worthReading(me, words, others)) {
          const f = app.vault.getAbstractFileByPath(path);
          if (f instanceof TFile) bodies.set(path, await app.vault.cachedRead(f));
        }
        return rankRelated(me, words, others, bodies);
      })();
      new RelatedModal(app, rows, r => { const f = app.vault.getAbstractFileByPath(r.path); if (f instanceof TFile) void read(f).then(done); }).open();
    },
    readLink: async (link, from) => { const f = find(link, from); return f ? read(f) : null; },
    linked: (from, n) => {
      const out: { path: string; name: string }[] = [];
      for (const path of Object.keys(app.metadataCache.resolvedLinks[from] ?? {})) {
        const f = app.vault.getAbstractFileByPath(path);
        if (path === from || !(f instanceof TFile) || fileKind(f.name) !== "text" || aiOffFor(path, aiOff())) continue;
        out.push({ path, name: f.basename });
        if (out.length >= n) break;
      }
      return out;
    },
  };
}
