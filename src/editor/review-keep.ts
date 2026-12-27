// Reviews used to be kept on this device while they were not finished (up to 0.5.3's tests). A rewrite waits at its
// lantern now, so nothing of that is written any more; what an older build left (parts of your notes) is cleared away.
import { loadLocal, saveLocal } from "../platform/vault-local";
import { forgetDrafts } from "./ask-drafts";

const KEY = "tex-lantern-reviews";
export function clearOldReviews() { if (loadLocal(KEY)) saveLocal(KEY, null); }
/** 清除全部 AI 数据: what is left of them goes too, and questions not sent. */
export function forgetAllReviews() { clearOldReviews(); forgetDrafts(); }
