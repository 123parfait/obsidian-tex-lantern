// Reading a PDF with the PDF.js that Obsidian brings along (0.5.5 整理资料): its pages as text, one at a
// time, and what the file says of itself. Only read, never written, renamed or moved. Nothing leaves this device here.
import { loadPdfJs } from "obsidian";
import { type TextPiece, pageText } from "../papers/pdf-text";
import { printedShift } from "../papers/printed";
import { type Box, boxesAt, spotOf } from "../papers/spot";

/** password = locked, broken = not a PDF that can be opened, off = this Obsidian has no reader for it. */
export type PdfTrouble = "password" | "broken" | "off";
export interface PdfFile {
  count: number;
  page(n: number): Promise<string>;
  /** Where this sentence stands on a page ("" = not sure); `end` = the page it goes on to. */
  spot(n: number, quote: string, end?: number): Promise<string>;
  /** That place as boxes, in parts of the page. */
  boxes(n: number, spot: string): Promise<Box[]>;
  /** What to add to a page for the number the journal printed on it (0 = the same, or not sure). */
  printed(): Promise<number>;
  /** Title and author in the file's own properties. */
  info: string[];
  /** A fingerprint of the content. */
  id: string;
  /** This page drawn as wide as this (CSS px). False = it could not be drawn, or another one was asked for meanwhile. */
  draw(n: number, canvas: HTMLCanvasElement, width: number): Promise<boolean>;
  close(): void;
}

/** So many pages tell how the journal numbers them (the first one often has no number). */
const LOOKED = 8;
/** The part of PDF.js used here. */
interface Paper { width: number; height: number; transform: number[] }
interface Page { getTextContent(): Promise<{ items: TextPiece[] }>; getViewport(o: { scale: number }): Paper; render(o: { canvas: HTMLCanvasElement; canvasContext: CanvasRenderingContext2D; viewport: Paper }): { promise: Promise<void>; cancel(): void }; cleanup?(): void }
interface Doc { numPages: number; getPage(n: number): Promise<Page>; getMetadata(): Promise<{ info?: Record<string, unknown> }> }
interface PdfJs { getDocument(o: Record<string, unknown>): { promise: Promise<Doc>; destroy(): Promise<void> } }
/** Where Obsidian keeps the tables of the older Chinese fonts: without them their letters come out empty. */
const TABLES = { cMapUrl: "/lib/pdfjs/cmaps/", cMapPacked: true, standardFontDataUrl: "/lib/pdfjs/standard_fonts/", wasmUrl: "/lib/pdfjs/wasm/" };

export async function fingerprint(data: ArrayBuffer): Promise<string> {
  const sum = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  return [...sum.slice(0, 10)].map(b => b.toString(16).padStart(2, "0")).join("");
}

export async function openPdf(data: ArrayBuffer): Promise<PdfFile | PdfTrouble> {
  const id = await fingerprint(data);
  let js: PdfJs;
  try { js = await loadPdfJs() as PdfJs; } catch { return "off"; }
  if (typeof js?.getDocument !== "function") return "off";
  const task = js.getDocument({ data: new Uint8Array(data), isEvalSupported: false, disableFontFace: true, verbosity: 0, ...TABLES });
  let doc: Doc;
  try { doc = await task.promise; } catch (e) { void task.destroy().catch(() => {}); return (e as { name?: string }).name === "PasswordException" ? "password" : "broken"; }
  let drawing: { cancel(): void } | null = null, asked = 0;
  const had = new Map<number, string>(), info: Record<string, unknown> = (await doc.getMetadata().catch(() => null))?.info ?? {};
  const pieces = async (n: number) => (await (await doc.getPage(n)).getTextContent()).items;
  return {
    count: doc.numPages, id, info: [info.Title, info.Author, info.Subject].filter((x): x is string => typeof x === "string" && !!x.trim()),
    page: async n => {
      let text = had.get(n);
      if (text === undefined) {
        // (a page that cannot be read is an empty one: said as not read, the others count)
        try { const p = await doc.getPage(n); text = pageText((await p.getTextContent()).items); p.cleanup?.(); } catch { text = ""; }
        had.set(n, text);
      }
      return text;
    },
    printed: async () => {
      try { return printedShift(await Promise.all(Array.from({ length: Math.min(LOOKED, doc.numPages - 1) }, async (_, i) => ({ n: i + 2, items: await pieces(i + 2) })))); } catch { return 0; }
    },
    // (a place that cannot be worked out is none: the link then goes to the page)
    spot: async (n, quote, end) => { try { return spotOf(await pieces(n), quote, end ? await pieces(end) : undefined); } catch { return ""; } },
    boxes: async (n, spot) => { try { return boxesAt(await pieces(n), spot, (await doc.getPage(n)).getViewport({ scale: 1 })); } catch { return []; } },
    draw: async (n, canvas, width) => {
      const my = ++asked;
      drawing?.cancel(); drawing = null;
      try {
        const p = await doc.getPage(n), ctx = canvas.getContext("2d"), sharp = Math.min(3, canvas.win.devicePixelRatio || 1);
        if (my !== asked || !ctx) return false;
        const viewport = p.getViewport({ scale: (width / p.getViewport({ scale: 1 }).width) * sharp });
        canvas.width = Math.round(viewport.width); canvas.height = Math.round(viewport.height);
        const job = drawing = p.render({ canvas, canvasContext: ctx, viewport });
        await job.promise;
        return my === asked;
      } catch { return false; }
    },
    close: () => { asked++; drawing?.cancel(); had.clear(); void task.destroy().catch(() => {}); },
  };
}
