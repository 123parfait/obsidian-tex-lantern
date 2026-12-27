// A discussion with no note at all (新的讨论, spec S7): its "note" is a name of its own, never a file of the vault.
import { T } from "../i18n";

export const FREE_NOTE = "tl-talk:";
export const isFree = (note: string) => note.startsWith(FREE_NOTE);
/** A note's name as shown: the file name without its folders and ".md". */
export const nameOf = (path: string) => path.replace(/^.*\//, "").replace(/\.md$/i, "");

/** Why a kept discussion has no place in its note: you took it off (it has none), several could be it, or its text is gone. The same words everywhere. */
export const noPlaceWords = (k: { place?: unknown; unsure?: boolean }) => (!k.place ? T("没有关联位置", "not linked") : k.unsure ? T("位置不确定", "not sure where") : T("原文位置已失效", "its place is gone"));
