// The topic of a list or table request, kept as a heading over it: "请帮我做个电机控制表格" → "## 电机控制" and the
// table, "给我列一份期末复习清单" → "## 期末复习" and the to-do list. What you typed is not thrown away.
import { hasTopic, requestWords, understand } from "./parse";

const HEAD_ZH = /(的)?(待办清单|待办事项|任务清单|任务列表|表格|清单|列表|待办|任务|书单|表)$/;
const HEAD_EN = /\s+(checklist|todo list|to-do list|list|table|todos|tasks)$/;
/** Structures that get a heading for their topic (a heading, callout or code block has its own place for words). */
export const TOPIC_IDS = new Set(["table", "todo", "ul", "ol"]);

/** The topic words of a request ("电机控制", "Guest list"), or null when it only names the structure. */
export function topicOf(request: string): string | null {
  if (!hasTopic(request)) return null;
  const w = requestWords(request).trim();
  // What is left must not be a kind of structure itself ("有序列表", "to do list", "check list")
  const kind = (t: string) => understand(t).some(m => m.sure);
  if (/[一-龥]/.test(w)) {
    if (!HEAD_ZH.test(w)) return null;
    if (/^(有序|无序|编号|对比|勾选|普通|空白?|简单)$/.test(w.replace(HEAD_ZH, ""))) return null;
    const t = w.replace(HEAD_ZH, "").replace(/的$/, "");
    return /^[一-龥A-Za-z0-9 ]{2,12}$/.test(t) && !kind(t) ? t : null;
  }
  // English keeps the whole name ("## Guest list"): "## Guest" would read as a different thing
  const front = w.replace(HEAD_EN, "");
  return front !== w && /^[a-z0-9 ]{3,40}$/.test(w) && !kind(front) && !/^(to ?do|check|wait|waiting|bullet|numbered|ordered|unordered|task)$/.test(front) ? w[0].toUpperCase() + w.slice(1) : null;
}
