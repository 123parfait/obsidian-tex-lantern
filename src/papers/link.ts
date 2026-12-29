// Links to a document of 整理资料, and to a page of it (0.5.5). One in your vault is linked the way Obsidian does it. One
// that stays outside the vault gets a link of this plugin: it names the content (its fingerprint) and the file, never the
// folders of your computer, so it is right on every device; where the file is, each computer keeps for itself. Pure.

/** The protocol a link to a document outside the vault opens (services/outside.ts). */
export const ACTION = "tex-lantern-source";
const HEAD = `obsidian://${ACTION}?`;
export const outsideLink = (id: string, name: string) => `${HEAD}id=${id}&name=${encodeURIComponent(name).replace(/[()']/g, c => "%" + c.charCodeAt(0).toString(16))}`;
export const isOutside = (link: string) => link.startsWith(HEAD);
/** What stands in the place of a note's path for a document: the PDF of the vault, or the link of one outside. */
export const isDoc = (path: string) => /\.pdf$/i.test(path) || isOutside(path);
export { docName as shortOf } from "../context/sent";
/** The content and the file name such a link stands for (null = not one of ours, or made up). */
export function readOutside(link: string): { id: string; name: string; page: number; spot: string } | null {
  if (!isOutside(link)) return null;
  const q = new URLSearchParams(link.slice(HEAD.length)), id = q.get("id") ?? "";
  return /^[0-9a-f]{20}$/.test(id) ? { id, name: q.get("name") ?? "", page: Math.max(1, Math.floor(Number(q.get("page")) || 1)), spot: /^\d+(?:,\d+){3}$/.exec(q.get("at") ?? "")?.[0] ?? "" } : null;
}

/** Words that may stand in a link: nothing in them ends it. */
export const cleanWords = (s: string) => s.replace(/\[\[|\]\]/g, " ").replace(/\|/g, "/").replace(/\s+/g, " ").trim();
/** A link as it is written: `link` = what Draft.link says, `spot` = the place of its sentence on that page (papers/spot.ts). */
export function sourceLink(link: string, page: number | undefined, words: string, spot = ""): string {
  if (isOutside(link)) return `[${words.replace(/[[\]]/g, "\\$&")}](${link}${page ? `&page=${page}${spot && `&at=${spot}`}` : ""})`;
  return `[[${link}${page ? `#page=${page}${spot && `&selection=${spot}`}` : ""}|${words}]]`;
}
/** Both kinds of links to a document, wherever they stand in a text. */
export const SOURCE_LINKS = () => new RegExp(String.raw`\[\[([^\]|#]+\.pdf)(?:#page=(\d+)(?:&selection=(\d+(?:,\d+){3}))?)?(?:\|((?:(?!\]\]).)*))?\]\]|\[((?:\\.|[^\]\\])*)\]\((${HEAD.replace(/[?/.]/g, "\\$&")}[^)\s]*?)(?:&page=(\d+)(?:&at=(\d+(?:,\d+){3}))?)?\)`, "gi");
export interface Found { link: string; page: number; /** "" = only the page. */ spot: string; /** What it shows ("" = nothing of its own). */ words: string }
export const foundLink = (m: RegExpMatchArray | RegExpExecArray): Found => (m[6] ? { link: m[6], page: Number(m[7]) || 0, spot: m[8] ?? "", words: m[5].replace(/\\([[\]])/g, "$1") } : { link: m[1].trim(), page: Number(m[2]) || 0, spot: m[3] ?? "", words: m[4] ?? "" });
export function readLink(s: string): Found | null { const m = SOURCE_LINKS().exec(s); return m && foundLink(m); }
/** What a click on it opens: the place Obsidian knows, or our own link. */
export const targetOf = (f: Pick<Found, "link" | "page"> & { spot?: string }) => (isOutside(f.link) ? `${f.link}&page=${f.page || 1}${f.spot ? `&at=${f.spot}` : ""}` : `${f.link}${f.page ? `#page=${f.page}${f.spot ? `&selection=${f.spot}` : ""}` : ""}`);
