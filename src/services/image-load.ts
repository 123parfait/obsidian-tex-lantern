// Pictures of the vault for a deep request: found by their link the way Obsidian finds them, read from disk, and
// made smaller when a side is longer than LONG_SIDE (nothing is downloaded, nothing is written into the vault).
// Also which AI can see pictures (found out by the Check button, or by a refusal) and what pictures cost with it.
import { cardNameOf } from "./card-face";
import { drawingHost } from "./drawings";
import { papersIn } from "./find-host";
import type { AiPick } from "../ai/which";
import { noteTrouble } from "../platform/trouble";
import type { App, TFile } from "obsidian";
import type { AskImage } from "../ai/provider";
import { apiBase, presetOf } from "../ai/providers/openai-services";
import { Embed, LONG_SIDE, imageSize, pictureTokens } from "../context/images";
import type { CoachSettings } from "../settings/settings";

const MIME = { png: "image/png", jpeg: "image/jpeg", webp: "image/webp" } as const;

/** Which AI (and model) a "can see pictures" answer is about: the deep model, as deep requests are the ones with pictures. */
export function visionKey(s: Pick<CoachSettings, "aiBackend" | "aiBaseUrl" | "aiModel" | "aiModelDeep">): string {
  const model = s.aiModelDeep ?? s.aiModel ?? "";
  return s.aiBackend === "openai" ? `openai|${apiBase(s.aiBaseUrl) ?? s.aiBaseUrl}|${model}` : `${s.aiBackend}|${model}`;
}

/** How the AI in use counts picture tokens, where it says so (Claude, OpenAI); null = not known. */
export function countsFor(s: Pick<CoachSettings, "aiBackend" | "aiBaseUrl">): "claude" | "openai" | null {
  if (s.aiBackend === "claude") return "claude";
  if (s.aiBackend === "codex") return "openai";
  const p = s.aiBackend === "openai" ? presetOf(s.aiBaseUrl) : null;
  return p?.id === "claude" ? "claude" : p?.id === "openai" ? "openai" : null;
}

/** Bytes as base64 (in chunks: a large picture would overflow one call). */
export function toBase64(buf: ArrayBuffer): string {
  const b = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

/** A picture whose long side is over LONG_SIDE drawn smaller (the same format); null = it is small enough, or cannot be drawn here. */
async function shrink(buf: ArrayBuffer, mime: string, w: number, h: number): Promise<ArrayBuffer | null> {
  if (Math.max(w, h) <= LONG_SIDE || typeof createImageBitmap !== "function" || typeof document === "undefined") return null;
  const k = LONG_SIDE / Math.max(w, h), bmp = await createImageBitmap(new Blob([buf], { type: mime }));
  const c = createEl("canvas"); // Obsidian's own helper (the plugin review asks for it)
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  c.getContext("2d")?.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  const blob = await new Promise<Blob | null>(done => c.toBlob(done, mime, 0.9));
  return blob ? blob.arrayBuffer() : null;
}

/** What the tasks need for pictures, from the app. */
export function pictureHost(getApp: () => App, settings: () => CoachSettings, saveSoon: () => void) {
  const sizes = new Map<string, [number, number] | null>(); // picture path → its size (null = being read, or unreadable)
  const fileOf = (note: string, link: string): TFile | null => getApp().metadataCache.getFirstLinkpathDest(link.replace(/[#|?].*$/, ""), note);
  const fullPath = (path: string) => (getApp().vault.adapter as { getFullPath?: (p: string) => string }).getFullPath?.(path);
  const sizeOf = async (f: TFile) => {
    if (sizes.has(f.path)) return;
    sizes.set(f.path, null);
    try { sizes.set(f.path, imageSize(new Uint8Array(await getApp().vault.readBinary(f)))); } catch (e) { noteTrouble("image-size", e); /* stays unknown */ }
  };

  return {
    drawings: drawingHost(getApp), // the ones AI makes (0.5.5)
    cardName: (link: string, note: string) => cardNameOf(getApp(), link, note),
    papers: (note: string, scope: string) => papersIn(getApp(), note, scope),
    noteName: (path: string, note: string) => { const f = getApp().vault.getFileByPath(path); return f ? getApp().metadataCache.fileToLinktext(f, note) : path.replace(/\.md$/i, ""); },
    async loadPictures(note: string, embeds: readonly Embed[]): Promise<AskImage[]> {
      const out: AskImage[] = [];
      for (const e of embeds) {
        const f = fileOf(note, e.link), mime = e.kind === "other" ? null : MIME[e.kind];
        if (!f || !mime) continue;
        try {
          const buf = await getApp().vault.readBinary(f), size = imageSize(new Uint8Array(buf));
          if (!size) continue;
          sizes.set(f.path, size);
          const small = await shrink(buf, mime, size[0], size[1]);
          // A program that reads files gets the file itself when it went unchanged
          const path = small ? undefined : fullPath(f.path);
          out.push({ name: e.link, mime, data: toBase64(small ?? buf), ...(path ? { path } : {}) });
        } catch (e) { noteTrouble("image-read", e); /* left out: it is named as not sent */ }
      }
      return out;
    },
    seesPictures(): boolean | undefined { return settings().aiVision[visionKey(settings())]; },
    cannotSee(ai?: AiPick) { const s = settings(); s.aiVision[visionKey(ai ?? s)] = false; saveSoon(); },
    /** About how many tokens; null until the sizes are read (they are read now, for the next time it is asked). */
    pictureTokens(note: string, embeds: readonly Embed[]): number | null {
      const counts = countsFor(settings());
      if (!counts) return null;
      let total = 0, known = true;
      for (const e of embeds) {
        const f = fileOf(note, e.link), size = f ? sizes.get(f.path) : null;
        if (f && !size) void sizeOf(f);
        if (!size) known = false; else total += pictureTokens(size[0], size[1], counts) ?? 0;
      }
      return known && total ? total : null;
    },
  };
}

/**
 * A picture pasted or dropped into a discussion box (PNG, JPEG or WebP), made small enough; null = not a picture
 * that can be sent. Nothing is written into the vault: it lives with that one question only.
 */
export async function readPasted(file: Blob, name: string): Promise<AskImage | null> {
  const mime = (Object.values(MIME) as string[]).includes(file.type) ? file.type as AskImage["mime"] : null;
  if (!mime) return null;
  try {
    const buf = await file.arrayBuffer(), size = imageSize(new Uint8Array(buf));
    if (!size) return null;
    const small = await shrink(buf, mime, size[0], size[1]);
    return { name, mime, data: toBase64(small ?? buf) };
  } catch { return null; }
}
