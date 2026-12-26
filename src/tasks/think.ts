// How hard AI thinks about a request (思考). ";;" writes for you: always quick, there is nothing to choose. ";;;"
// thinks with you: 自动 (what it starts with), 快 or 深入. 自动 is decided here, on this computer, from the words of the
// request alone (no request of its own): only what is plainly small goes quick (change the wording, translate, the
// meaning of one word), everything else, and whatever is not clear, is thought through.
import type { Task, Think, ThinkPick } from "./types";

/** How long a small request may be (Chinese characters count as they are, English words as about four letters each). */
const SHORT = 40, WORD = 14;

/** Something to work out, to judge or to look up: never a small request, whatever else it says. */
const HARD = new RegExp([
  "为什么|为何|怎么(?!说|写|读|念|拼|翻)|如何|是否|能不能|会不会|对不对|是不是|原因|原理|证明|推导|推出|计算|算一|算出|多少|几[个次种步倍]|比较|对比|相比|区别|差别|差在|差多少|差距|分析|评估|评价|检查|核对|验证|判断|建议|方案|设计|优缺点|解释|说明|展开|详细|补充|总结|归纳|结论|数据|步骤|例子|举例|哪[个些种里]",
  "\\b(?:why|how(?! (?:do|would) (?:you|i|we) (?:say|write|spell|pronounce))|whether|which|prove|proof|deriv\\w*|solve|calculat\\w*|comput\\w*|compar\\w*|differ\\w*|analy[sz]\\w*|evaluat\\w*|check|verify|explain|expand|detail\\w*|summar\\w*|conclu\\w*|example|steps?|design|advice|should|versus|vs)\\b",
].join("|"), "i");

/** Changing the words only: another language, shorter, smoother, another form. */
const WORDING = new RegExp([
  "翻译|译[成为]|翻成|(?:换|改|写|变)[成为](?:中文|英文|汉语|英语|日文|日语|法文|法语|德文|德语|列表|表格|一句话|一段话|口语|书面语|更?正式|被动|主动|过去时|现在时)|用(?:中文|英文|日文|法文|德文)(?:说|写|表达)?$|润色|通顺|顺一点|错别字|改错字|语法|标点|精简|缩短|再?(?:更|再)?(?:简?短|简洁|简单|口语|正式|通俗)(?:一?点|一?些)",
  "\\b(?:translat\\w*|(?:in|into|to) (?:english|chinese|french|german|japanese|spanish)|polish|proofread|typos?|spelling|grammar|punctuation|shorten|shorter|simpler|rephrase|reword|more (?:formal|casual|concise)|less formal|(?:as|into) (?:a )?(?:list|table|one sentence|bullets?))\\b",
].join("|"), "i");

/** What one word or name means, or how it is said or written in another language: the words around the name. */
const ONE_WORD: readonly RegExp[] = [
  /^(?:请问|问一下)?什么(?:是|叫)(.+)$/, /^(?:请问)?(.+?)(?:是|指的是|是指|代表)?(?:什么意思|的意思|的定义|的全称|的缩写|的读音|是什么)$/, /^(.+?)(?:用)?(?:英文|中文|英语|汉语|日语|法语|德语)?怎么(?:说|写|读|念|拼|翻译?)$/, /^(.+?)的(?:英文|中文|英语|全称|同义词|近义词|反义词)(?:是什么)?$/,
  /^what (?:is|are|does) (?:an? |the )?(.+?)(?: mean| stand for)?$/i, /^(?:define|meaning of|definition of|synonyms? (?:for|of)) (?:an? |the )?(.+)$/i, /^how (?:do|would) (?:you|i|we) (?:say|write|spell|pronounce) (.+)$/i,
];

const bare = (s: string) => s.trim().replace(/[\s?？。.!！,，;；:：]+$/, "").replace(/[“”"'「」《》]/g, "");
/** Length as read: a run of English letters counts by its words. */
const size = (s: string) => s.replace(/[A-Za-z]+/g, w => "x".repeat(Math.max(1, Math.round(w.length / 4)))).replace(/\s+/g, "").length;

/** 自动: how hard this request is to be thought about. along = other notes, files or pictures go with it, to be read with care. Not sure = high. */
export function autoThink(request: string, along = false): Think {
  const q = bare(request);
  if (!q || along || /\n/.test(q) || size(q) > SHORT) return "high";
  for (const r of ONE_WORD) {
    const name = r.exec(q)?.[1]?.trim();
    // "这个数" / "it" points at something in the note: that is a question about the note, not about a word
    if (name && size(name) <= WORD && !/^(?:这|那|它|上|下|前|此|该|本|其)|[，,、和与]|^(?:this|that|it|these|those|above)\b|\band\b/i.test(name) && !HARD.test(name)) return "low";
  }
  return WORDING.test(q) && !HARD.test(q) ? "low" : "high";
}

/** What a task is thought about with: what was chosen and what that comes to (nothing chosen, nothing to say, for ";;"). */
export function thinkOf(t: Pick<Task, "mode" | "think" | "asking" | "sent" | "paths">, pictures = false): { chosen: ThinkPick; used: Think } | undefined {
  if (t.mode !== "deep") return undefined;
  const chosen = t.think ?? "auto", other = !!t.sent?.some(s => s.kind === "file" || !t.paths.includes(s.path));
  return { chosen, used: chosen === "auto" ? autoThink(t.asking, pictures || other) : chosen };
}
