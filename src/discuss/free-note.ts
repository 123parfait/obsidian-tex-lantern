// A discussion with no note at all (新的讨论, spec S7): its "note" is a name of its own, never a file of the vault.
export const FREE_NOTE = "tl-talk:";
export const isFree = (note: string) => note.startsWith(FREE_NOTE);
/** A note's name as shown: the file name without its folders and ".md". */
export const nameOf = (path: string) => path.replace(/^.*\//, "").replace(/\.md$/i, "");
