// A file let go over an open request (0.5.5, picture 6): it stands in the question as a link, where you see it and can
// take it out again. A PDF alone means 收进资料表. Nothing is read or sent by it: Enter does that, as always.
import { T } from "../i18n";
import { isFileDrag } from "./talk-attach";

export interface DropBox { dom: HTMLElement; input: HTMLTextAreaElement; /** The link of what was dragged out of Obsidian's file list (null = nothing of this vault). */ link: (address: string) => string | null; say: (text: string) => void }

export function askDrop({ dom, input, link, say }: DropBox) {
  const off = () => { dom.removeClass("is-drop"); delete dom.dataset.drop; };
  dom.addEventListener("dragover", e => {
    const types = Array.from(e.dataTransfer?.types ?? []);
    if (!e.dataTransfer || !(isFileDrag(types) || types.includes("text/plain"))) return;
    e.preventDefault(); e.stopPropagation();
    if (!isFileDrag(types)) { e.dataTransfer.dropEffect = "none"; return; }
    e.dataTransfer.dropEffect = "copy";
    dom.addClass("is-drop"); dom.dataset.drop = T("松手，放进这次请求", "Let go to put it into this request");
  });
  dom.addEventListener("dragleave", e => { const to = e.relatedTarget; if (!to || !("nodeType" in to) || !dom.contains(to as Node)) off(); });
  dom.addEventListener("drop", e => {
    off();
    const dt = e.dataTransfer;
    if (!dt) return;
    e.preventDefault(); e.stopPropagation();
    if (!isFileDrag(Array.from(dt.types))) return;
    const links = dt.files.length ? [] : (dt.getData("text/uri-list") || dt.getData("text/plain")).split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(link).filter((l): l is string => !!l);
    if (!links.length) { say(T("它不在笔记库里：先拖进左边的文件列表，再从那里拖过来", "It is not in this vault: drag it into the file list on the left first, then from there")); return; }
    say("");
    const at = input.selectionStart ?? input.value.length, before = input.value.slice(0, at), after = input.value.slice(input.selectionEnd ?? at);
    const lead = !input.value.trim() && links.every(l => /\.pdf(?:\|[^\]]*)?\]\]$/i.test(l)) ? T("收进资料表", "Add to my sources") : "";
    const text = (lead || before) + (/\S$/.test(lead || before) ? " " : "") + links.join(" ") + (after && !/^\s/.test(after) ? " " : "");
    input.value = text + after;
    input.setSelectionRange(text.length, text.length);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.focus();
  });
}
