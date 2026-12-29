import { apiBase } from "../ai/providers/openai-services";
import { AiUsage, DayStat, emptyUsage, readUsage } from "../ai/usage";
import type { KeyMap } from "./keys";
import type { PracticeProgress } from "../features/practice/progress";
import type { ModelChoice } from "../ai/provider";
import { HabitData, emptyHabits, keepTop } from "../learning/habits";
import type { Lang } from "../i18n";
import { DeviceAi, readDeviceAi } from "./device";
import { type KnownAi, commandOf, readKnown, rememberAi, textsBy } from "./known-ai";
import { type AiPick, aiKey, isProgram } from "../ai/which";
import { ABOUT_DEFAULTS, AboutOpts } from "../context/identity";
import { LAMP_SHOWS, type LampShow } from "../editor/lamps";

export interface CoachSettings {
  version: number;                // data format; see migrateSettings()
  enabled: boolean;
  showHints: boolean;
  fadeAfter: number;              // hide a rule's explanation after accepting it this many times (0 = never)
  learnFromVault: boolean;
  learnHabits: boolean;           // remember what you choose, change and write (the habits); off = nothing new is kept        // longer ghost text from formulas/words already in the notes
  showPreview: boolean;           // render what the text will look like after accepting
  previewSize: { w: number; h: number } | null; // the preview box as you dragged it (null = it fits its content)
  language: "auto" | Lang;
  muteAfter: number;              // Esc on the same hint this many times → stop showing it (0 = never)
  habits: HabitData;
  onboarded: boolean;             // old (0.1.x) practice note shown once — kept so old data still loads
  levelsShown: boolean;           // practice levels opened once on first run
  practiceFolder: string;
  mathTabOut: boolean;            // in a formula, Tab jumps past ) } ] and into the next box
  pairDelete: boolean;            // Backspace removes an empty pair: $|$  {|}  **|**
  mathPreview: boolean;           // small live preview while the cursor is in a formula
  styleRewrite: boolean;          // write local suggestions in your notation (\dfrac, \mathrm{d}x…), learned from your notes
  selectionTips: boolean;
  underlineProblems: boolean;     // underline a line you just wrote when it has a problem with a sure fix
  askTrigger: string;             // typed before a request to use the editor as an input box (default ";;")
  aiRules: string[];              // rules you taught (";;以后…"), sent with every ;; request         // selected text: gray text offers to turn it into a list, table, bold… (Tab applies)
  bracketColors: boolean;         // color brackets by depth in the formula you are in, highlight the pair around the cursor
  keys: Partial<KeyMap>;          // keys chosen by the user (missing = the OS default, see settings/keys.ts)
  practice: PracticeProgress;     // level cards: where you are and which levels are done
  aiSetupDone: boolean;           // first-run AI setup shown (done or skipped)
  aiReady: boolean | null;        // last check of the chosen AI: installed and signed in (null = never checked). Detection only.
  aiConsent: boolean;             // the user turned AI on themselves ("Use this" / a provider picked / the switch). Separate from aiReady:
                                  // finding a signed-in AI never turns it on, and nothing is sent by itself without this
  aiBackend: string;              // an AI provider id (ai/providers), or "off"
  aiCommand: string;              // path to the CLI in use; empty = find it (the others' paths: aiKnown)
  aiKnown: KnownAi[];             // the AIs set up here so far, each with its path, address and models (settings/known-ai.ts)
  aiBaseUrl: string;              // address of a web AI service (provider "openai": DeepSeek, Qwen, OpenAI, Claude, Gemini…)
  aiKeys: Record<string, string>; // API keys on Obsidian older than 1.11.4 (newer ones keep them in Obsidian's secret storage)
  aiModel: string;
  aiModelDeep: string | null;     // the model for ";;;" when it is thought through (tasks/think.ts); null = the same as aiModel
  aiPhone: DeviceAi | null;       // the AI choices of phones and tablets (the fields above are the computer's; see settings/device.ts). null = never chosen there
  aiModels: Record<string, { version: string | null; list: ModelChoice[]; actual?: string }>; // last model list per provider (refreshed on Check / new version); actual = the model "default" really used at the last Check
  aiBudget: AiBudget;             // how much AI may do: see BUDGETS (default "save": only when you press the AI key)
  aiUsage: AiUsage;               // today's AI numbers (requests, reported tokens, saved requests, acceptance)
  aiDays: DayStat[];              // one line per earlier day: suggestions taken, how many needed AI (the trend)
  aiDelay: number;                // ms of pause before asking on a pause (smart mode)
  aiContext: AboutOpts;           // what a request says about its note: title, headings, tags (on); folder, other properties (off)
  aiOffPaths: string[];           // folders / notes / patterns where AI is off (one rule each, see context/privacy.ts)
  papersFirst: boolean;             // a ";;;" question looks in the full text of your papers first
  readAsk: boolean;                 // 「笔记范围：自动」 asks before a note it found goes along (off only by your click, for this vault)
  aiNoCap: boolean;                 // no daily limit on requests TeX Lantern sends by itself (off by default)
  readyTell: ReadyTell;             // how a ready discussion tells you (see ReadyTell)
  lampShow: LampShow;               // which 灯痕 (discussion marks) show: all (default, user 12-27: a used answer keeps its gray lantern), only unfinished, unread and not used, none
  talkManyQuiet: boolean; aiReviewModel: Record<string, string>; // 「复核」 asks this model, by AI (none = aiModel)
  traceKeep: boolean;               // AI 痕迹: keep a record of what AI writes into notes (spec v0.9 T5; default on)
  traceBefore: boolean;             // …and the text a rewrite replaced (default off: it may hold what you deleted on purpose)           // "many discussions kept, back them up" is not said any more (you chose 以后不再提醒)
  talkGitTold: boolean;             // the vault is a Git repository and you were told once that discussions would go along
  talkFolder: string;               // where discussions are kept: "" = this device's plugin folder (default), else a folder in the vault
  movedFolders?: Record<string, string>; // where you moved a folder this plugin made (services/own-folder.ts)
  paperFolder: string;              // 整理资料: the vault folder of the cards ("" = 我的资料/卡片)
  talkKeepDays: number;             // days a discussion is kept on this device after it was last used (0 = none kept; KEEP_DAYS_MAX = always)
  lanternEntry: boolean;            // the faint lantern on an empty line: click (or the lantern key) for heading, table, formula… (on by default)
  selectionBar: boolean;            // a small toolbar above text selected with the mouse (bold, link, formula, ✦ lantern…; on by default)
  lanternTaught: boolean;           // the lantern was used once: its first-time line is not shown any more
  imageRows: boolean;               // pictures on one line are shown side by side and can be dragged there (extras/image-rows; on by default)
  aiPet: boolean;                   // the lantern bunny in the discussion boxes (on by default; picking works the same without it)
  aiParallelApi: number;            // AI requests at the same time with a web service (1–5, default 3)
  aiParallelCli: number;            // … and with a program on this computer (1–3, default 2): each one is a process
  aiImages: "ask" | "always" | "never"; // pictures near a ";;;" request: ask each time (default), always send, never send
  aiVision: Record<string, boolean>;    // which AI (and model) can see pictures, as found out (Check button, or a refusal); missing = not known
  learned: Record<string, number>;
}
/** The most AI requests at the same time: a web service takes more than programs on this computer (each is a process). */
export const PARALLEL_API_MAX = 5, PARALLEL_CLI_MAX = 3;
/** Days a discussion may be kept; this many = always (the default from 0.5.3, design baseline 1.0). */
export const KEEP_DAYS_MAX = 36500;
/** How a ready discussion tells you: the bubble and the side-by-side panel, only the mark at its line, or nothing (you find it at its request). */
export type ReadyTell = "panel" | "mark" | "none";
export const READY_TELLS: ReadyTell[] = ["panel", "mark", "none"];
const within = (v: unknown, min: number, max: number, or: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : or);
/** How many AI requests may run at the same time with the AI in use. */
export const parallelFor = (s: Pick<CoachSettings, "aiBackend" | "aiParallelApi" | "aiParallelCli">): number =>
  (s.aiBackend === "openai" ? within(s.aiParallelApi, 1, PARALLEL_API_MAX, 3) : within(s.aiParallelCli, 1, PARALLEL_CLI_MAX, 2));

/** Fresh default settings (new objects each time, so nothing is shared between two loads). */
export const defaults = (): CoachSettings => ({
  version: 6, enabled: true, showHints: true, fadeAfter: 8, learnFromVault: true, learnHabits: true, showPreview: true, previewSize: null, language: "auto", muteAfter: 3, habits: emptyHabits(), onboarded: false, levelsShown: false, practiceFolder: "TeX Lantern", mathTabOut: true, pairDelete: true, mathPreview: true, bracketColors: true, styleRewrite: true, selectionTips: true, underlineProblems: true, askTrigger: ";;", aiRules: [], keys: {}, practice: { level: 0, done: [] }, aiSetupDone: false, aiReady: null, aiConsent: false,
  aiBackend: "claude", aiCommand: "", aiKnown: [], aiBaseUrl: "", aiKeys: {}, aiModel: "sonnet", aiModelDeep: null, aiPhone: null, aiModels: {}, aiBudget: "save", aiUsage: emptyUsage(), aiDays: [], aiDelay: 1500, aiContext: { ...ABOUT_DEFAULTS }, aiOffPaths: [], papersFirst: true, readAsk: true, aiNoCap: false, readyTell: "panel", lampShow: "all", talkKeepDays: KEEP_DAYS_MAX, talkFolder: "", paperFolder: "", talkManyQuiet: false, aiReviewModel: {}, traceKeep: true, traceBefore: false, talkGitTold: false, lanternEntry: true, selectionBar: true, lanternTaught: false, imageRows: true, aiPet: true, aiParallelApi: 3, aiParallelCli: 2, aiImages: "ask", aiVision: {}, learned: {},
});
export const DEFAULTS: CoachSettings = defaults();

/** Settings that older versions saved but no longer exist. */
const OBSOLETE = ["latexSuiteMode", "aiEngine", "aiFormula", "aiAuto"];

/**
 * Saved data (any older version, or nothing) → current settings.
 * Only the user's own choices and what was learned are stored; built-in rules are never copied into the data,
 * so an update brings new rules to everyone. Learned habits, muted hints and progress are always kept.
 */
/** Learned counts kept for ids made from your notes (tags, property names). */
const MAX_NOTE_COUNTS = 500;

export function migrateSettings(raw: unknown): CoachSettings {
  const d = (raw && typeof raw === "object" ? { ...(raw as Record<string, unknown>) } : {}) as Record<string, unknown>;
  for (const k of OBSOLETE) delete d[k];
  const s = Object.assign(defaults(), d) as CoachSettings;
  if (d.aiConsent === true && typeof d.aiModel !== "string") s.aiModel = "haiku"; // (what it was up to 0.5.4)
  s.learned = Object.assign({}, s.learned);
  const ps = s.previewSize as unknown as { w?: unknown; h?: unknown } | null;
  s.previewSize = ps && typeof ps.w === "number" && typeof ps.h === "number" ? { w: ps.w, h: ps.h } : null;
  // Counts for tags and property names from your notes can pile up: keep the most seen ones
  const fromNotes = Object.fromEntries(Object.entries(s.learned).filter(([k]) => k.includes("prop-")));
  if (Object.keys(fromNotes).length > MAX_NOTE_COUNTS) { keepTop(fromNotes, MAX_NOTE_COUNTS); for (const k of Object.keys(s.learned)) if (k.includes("prop-") && !(k in fromNotes)) delete s.learned[k]; }
  s.habits = Object.assign(emptyHabits(), s.habits);
  s.practice = Object.assign({ level: 0, done: [] }, s.practice);
  s.keys = Object.assign({}, s.keys);
  s.aiRules = Array.isArray(s.aiRules) ? s.aiRules.filter(r => typeof r === "string") : [];
  const ctx = (s.aiContext ?? {}) as unknown as Record<string, unknown>;
  s.aiContext = Object.fromEntries(Object.entries(ABOUT_DEFAULTS).map(([k, v]) => [k, typeof ctx[k] === "boolean" ? ctx[k] : v])) as unknown as AboutOpts;
  s.aiOffPaths = Array.isArray(s.aiOffPaths) ? s.aiOffPaths.filter(r => typeof r === "string" && r.trim()) : [];
  if (!["ask", "always", "never"].includes(s.aiImages)) s.aiImages = "ask";
  s.aiNoCap = s.aiNoCap === true; s.readAsk = s.readAsk !== false; s.papersFirst = s.papersFirst !== false;
  s.imageRows = s.imageRows !== false;
  s.aiPet = s.aiPet !== false;
  s.lanternEntry = s.lanternEntry !== false;
  s.lanternTaught = s.lanternTaught === true;
  s.selectionBar = s.selectionBar !== false;
  if (!READY_TELLS.includes(s.readyTell)) s.readyTell = "panel";
  if (!LAMP_SHOWS.includes(s.lampShow)) s.lampShow = "all";
  s.talkKeepDays = within(s.talkKeepDays, 0, KEEP_DAYS_MAX, KEEP_DAYS_MAX);
  s.talkManyQuiet = s.talkManyQuiet === true;
  s.traceKeep = s.traceKeep !== false;
  s.traceBefore = s.traceBefore === true;
  s.talkGitTold = s.talkGitTold === true;
  for (const k of ["paperFolder", "talkFolder"] as const) s[k] = typeof s[k] === "string" && !s[k].split("/").includes("..") ? s[k].trim().replace(/^\/+|\/+$/g, "") : "";
  s.aiParallelApi = within(s.aiParallelApi, 1, PARALLEL_API_MAX, 3);
  s.aiParallelCli = within(s.aiParallelCli, 1, PARALLEL_CLI_MAX, 2);
  s.aiVision = Object.fromEntries(Object.entries(Object.assign({}, s.aiVision)).filter(([, v]) => typeof v === "boolean"));
  if (typeof s.askTrigger !== "string" || triggerProblem(s.askTrigger)) s.askTrigger = ";;";
  s.aiModels = Object.assign({}, s.aiModels);
  s.aiKeys = textsBy(s.aiKeys); s.aiReviewModel = textsBy(s.aiReviewModel);
  if (typeof s.aiBaseUrl !== "string") s.aiBaseUrl = "";
  if (typeof s.aiModelDeep !== "string") s.aiModelDeep = null;
  s.aiPhone = readDeviceAi(s.aiPhone);
  s.aiKnown = readKnown(s.aiKnown);
  s.aiUsage = readUsage(s.aiUsage);
  s.aiDays = Array.isArray(s.aiDays) ? s.aiDays.filter(x => x && typeof x.day === "string") : [];
  if (!(s.aiBudget in BUDGETS)) s.aiBudget = "save";
  // Before version 4, a check could switch AI on by itself: ask again instead of assuming the user agreed
  if (typeof d.version !== "number" || d.version < 4) s.aiConsent = false;
  // Before version 5 there were two switches instead of budget modes: "ask on a pause" on → smart, else save
  if (typeof d.version !== "number" || d.version < 5) s.aiBudget = raw && (raw as Record<string, unknown>).aiAuto === true ? "smart" : "save";
  // Before version 6 discussions were kept 30 days by default: the old default becomes "always" (a choice stays)
  if ((typeof d.version !== "number" || d.version < 6) && s.talkKeepDays === 30) s.talkKeepDays = KEEP_DAYS_MAX;
  s.version = DEFAULTS.version;
  return s;
}

// ── AI: "found and working" (aiReady) and "the user said yes" (aiConsent) are two separate things ──

/** AI may be asked without a key press (formula guesses at $, messy math, asking on a pause) — if the budget allows. */
export const aiMayRunByItself = (s: CoachSettings) => s.aiConsent && s.aiBackend !== "off" && s.aiReady === true;

// ── AI budget: four modes, from no AI at all to AI wherever it helps. Modes never give consent by themselves. ──

/**
 * Signs that ordinary writing uses in runs ("……", "...", "!!!", "---", "https://"): a trigger made only of them would
 * take your own punctuation for a request, and taking the answer would delete it (user review, 0.5.0). ";" is not one
 * of them: ";;" is the default.
 */
const PROSE_SIGNS = /^[。，、！？：…—\-.,!?:~·/'"“”‘’()（）[\]]+$/;

/** Why a trigger cannot be used (zh, en), or null when it is fine: at least 2 signs, no spaces, not only punctuation. */
export function triggerProblem(t: string): [string, string] | null {
  if (t.length < 2 || /\s/.test(t)) return ["至少两个字符，中间不能有空格", "At least 2 characters, no spaces"];
  if (PROSE_SIGNS.test(t)) return ["正文里常用的标点（比如 。。 .. !! -- //）会把你自己的标点当成请求，换一个吧，比如 ;; 或 @@", "Punctuation used in ordinary writing (like .. !! -- //) would take your own punctuation for a request: pick another, like ;; or @@"];
  return null;
}

export type AiBudget = "local" | "save" | "balanced" | "smart";
export interface Budget { manual: boolean; formula: boolean; prose: boolean; cap: number }
/** manual = the AI key; formula = guess whole formulas / rewrite messy math by itself; prose = continue text on a pause (off in every mode since 0.5.0: a pause may be you still thinking). */
export const BUDGETS: Record<AiBudget, Budget> = {
  local:    { manual: false, formula: false, prose: false, cap: 0 },
  save:     { manual: true,  formula: false, prose: false, cap: 0 },
  balanced: { manual: true,  formula: true,  prose: false, cap: 50 },
  smart:    { manual: true,  formula: true,  prose: false, cap: 200 },
};
export const BUDGET_ORDER: AiBudget[] = ["local", "save", "balanced", "smart"];

/** What AI may do right now. autoToday = requests TeX Lantern sent by itself today (stops at the daily cap). */
export function aiMay(s: CoachSettings, what: "manual" | "formula" | "prose", autoToday: number): boolean {
  const b = BUDGETS[s.aiBudget] ?? BUDGETS.save;
  if (what === "manual") return b.manual && s.aiConsent && s.aiBackend !== "off";
  return b[what] && aiMayRunByItself(s) && autoToday < capOf(s);
}

/** How many requests a day TeX Lantern may send by itself in this mode (Infinity = you took the limit off). */
export const capOf = (s: Pick<CoachSettings, "aiBudget" | "aiNoCap">): number => {
  const cap = (BUDGETS[s.aiBudget] ?? BUDGETS.save).cap;
  return cap > 0 && s.aiNoCap ? Infinity : cap;
};

/** Cached AI answers may be shown (they cost nothing): the user agreed and the mode uses AI by itself. */
export const aiAnswersShown = (s: CoachSettings) => (BUDGETS[s.aiBudget] ?? BUDGETS.save).formula && aiMayRunByItself(s);

/**
 * After checking which AI tools are installed and signed in: only note whether the chosen one works.
 * The choice and the consent stay exactly as the user left them (AI off stays off).
 */
export function noteCheck(s: CoachSettings, readyIds: string[]) {
  if (s.aiBackend !== "off") s.aiReady = readyIds.includes(s.aiBackend);
}

/** The user picked an AI tool ("Use this" in the setup, or the "Use" menu in the settings): that is their yes. */
export function chooseAi(s: CoachSettings, id: string, model: string, ready: boolean | null) {
  rememberAi(s); // the one you leave: its path and models are there when you come back
  if (isProgram(id) && (id !== s.aiBackend || aiKey(s) !== aiKey({ ...s, aiModel: model }))) s.aiCommand = commandOf(s, id, model);
  s.aiBackend = id;
  s.aiModel = model;
  s.aiModelDeep = null; // another AI: its deep requests start with the same model again
  s.aiConsent = id !== "off";
  s.aiReady = id === "off" ? null : ready;
}

/** Use an AI that was set up before, with the program and the models it had (「换成它」). What is on its way goes on with the AI it was sent to. */
export function switchAi(s: CoachSettings, k: AiPick) {
  // Left from the card, it stays on the card: an address of your own too, also before its first answer in this version
  rememberAi(s, s, s.aiConsent && s.aiBackend === "openai" && !!apiBase(s.aiBaseUrl));
  Object.assign(s, { aiBackend: k.aiBackend, aiModel: k.aiModel, aiModelDeep: k.aiModelDeep, aiConsent: true, aiReady: true },
    isProgram(k.aiBackend) ? { aiCommand: k.aiCommand } : { aiBaseUrl: k.aiBaseUrl });
}

/** "AI off" in the settings: nothing is sent any more, but the AI chosen before (and its model) stays for next time. */
export function aiOff(s: CoachSettings) { s.aiConsent = false; }
/** The AI the settings show as chosen: none while you have not said yes to it. */
export const aiShown = (s: CoachSettings) => (s.aiConsent ? s.aiBackend : "off");
