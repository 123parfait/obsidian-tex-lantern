// The topic of a list or table request, kept as a heading over it: "请帮我做个读书笔记表格" → "## 读书笔记" and the
// table, "给我列一份期末复习清单" → "## 期末复习" and the to-do list. What you typed is not thrown away.
import { requestWords, understand } from "./parse";

const HEAD_ZH = /(的)?(待办清单|待办事项|任务清单|任务列表|表格|清单|列表|待办|任务|书单|表)$/;
const HEAD_EN = /\s+(checklist|todo list|to-do list|list|table|todos|tasks)$/;
/** Structures that get a heading for their topic (a heading, callout or code block has its own place for words). */
const KIND_ZH = /^(有序|无序|编号|数字|对比|勾选|普通|空白?|简单|待办|代办|待做|要做|任务|个人|我的|一个|一份|一张)$/;
export const TOPIC_IDS = new Set(["table", "todo", "ul", "ol"]);

/** The topic words of a request ("读书笔记", "Guest list"), or null when it only names the structure. */
export function topicOf(request: string): string | null {
  const w = requestWords(request).trim();
  // What is left must not only say which kind of list it is ("有序列表", "待办清单", "to do list"); any other words
  // are the topic, even ones that name something else too ("学习计划表格", "公式推导清单", "微积分表格")
  if (/[一-龥]/.test(w)) {
    if (!HEAD_ZH.test(w)) return null;
    const t = w.replace(HEAD_ZH, "").replace(/的$/, "");
    return /^[一-龥A-Za-z0-9 ]{2,12}$/.test(t) && !KIND_ZH.test(t) ? t : null;
  }
  // English keeps the whole name ("## Guest list"): "## Guest" would read as a different thing
  const front = w.replace(HEAD_EN, "");
  return front !== w && /^[a-z0-9 ]{3,40}$/.test(w) && !understand(front).some(m => m.sure) && !/^(to ?do|check|wait|waiting|bullet|numbered|ordered|unordered|task)$/.test(front) ? w[0].toUpperCase() + w.slice(1) : null;
}
