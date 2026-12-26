// 「复制诊断信息」 (code review 12-22): recent problems by code only; nothing of a note, a path or an address
import { eq } from "./harness";
import { clearTroubles, noteTrouble, noted, troubleCode, troubles } from "../src/platform/trouble";
import { diagnosticsText } from "../src/services/diagnostics";

{
  const busy = Object.assign(new Error("EBUSY: resource busy or locked, open 'C:\\Users\\me\\vault\\私人日记.md'"), { code: "EBUSY" });
  eq("trouble code: a system code, never the message with the path", troubleCode(busy), "EBUSY");
  eq("trouble code: our own word-like codes", [troubleCode(new Error("timeout")), troubleCode("NOT_SIGNED_IN")], ["timeout", "NOT_SIGNED_IN"]);
  eq("trouble code: any other message → only its kind", [troubleCode(new TypeError("cannot read 私人日记 of undefined")), troubleCode(new Error("note 秘密 failed"))], ["TypeError", "Error"]);
  clearTroubles();
  for (let i = 0; i < 60; i++) noteTrouble("history-read", busy);
  eq("trouble list: only the last 50 kept", troubles().length, 50);
  clearTroubles();
  const back = noted("history-file", null)(busy);
  eq("noted(): the fallback value, and the problem noted", [back, troubles().map(t => t.where + " " + t.code)], [null, ["history-file EBUSY"]]);
}

{
  const text = diagnosticsText({ version: "0.5.3", obsidian: "1.8.7", os: "windows", mobile: false, ai: "codex", aiReady: true, language: "zh",
    talks: 12, troubles: [{ at: Date.now(), where: "history-read", code: "EBUSY" }] });
  eq("diagnostics: versions, system, AI kind, count, problems", [text.includes("TeX Lantern 0.5.3"), text.includes("Obsidian 1.8.7 · windows"), text.includes("AI: codex (checked)"), text.includes("Discussions kept: 12"), text.includes("history-read  EBUSY")], [true, true, true, true, true]);
  const odd = diagnosticsText({ version: "0.5.3", obsidian: "1.8.7", os: "linux", mobile: false, ai: "http://my.host/私人", aiReady: null, language: "auto", talks: 0, troubles: [] });
  eq("diagnostics: anything not a short plain word is not said", [odd.includes("my.host"), odd.includes("AI: other"), odd.includes("No problems")], [false, true, true]);
  clearTroubles();
}
