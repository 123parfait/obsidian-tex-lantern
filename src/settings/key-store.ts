// What the plugin does with API keys at start-up and when you type one (the rules are in api-key.ts): the notices.
import { type App, Notice } from "obsidian";
import { T } from "../i18n";
import { type KeyPlace, moveOldKeys, setApiKey } from "./api-key";

export { type KeyPlace, getApiKey } from "./api-key";

interface Holder { aiKeys: Record<string, string>; aiBaseUrl: string }

/** A key typed in the settings or the setup window: stored, and said plainly when the secret storage refused it. */
export async function keepKey(app: App, s: Holder, key: string, save: () => Promise<void>): Promise<KeyPlace> {
  const had = Object.keys(s.aiKeys).length;
  const where = setApiKey(app, s, s.aiBaseUrl, key);
  if (where === "failed" && key.trim()) new Notice(T("Obsidian 的密钥存储没有收下这个 key：这次运行里照常可用，重启后要再填一次。它没有写进插件的设置文件。", "Obsidian's secret storage did not take this key: it works until Obsidian restarts, then type it again. It was not written to the plugin's settings file."), 9000);
  if (Object.keys(s.aiKeys).length !== had) await save(); // an old copy left the settings
  return where;
}

/** Keys an older version left in data.json go to Obsidian's secret storage; said once when that cannot be done. */
export function moveKeysOnLoad(app: App, s: Holder, save: () => Promise<void>) {
  if (!Object.keys(s.aiKeys).length) return;
  const r = moveOldKeys(app, s);
  if (r.moved) void save();
  if (r.session || r.failed) new Notice(r.session
    ? T("TeX Lantern：这个版本的 Obsidian 还没有密钥存储（1.11.4 起才有）。旧版本存在插件设置里的 API key 原样留着、这次照常用；升级 Obsidian 后会自动移进密钥存储。在设置里改或清空 key，就会从设置文件里删掉。", "TeX Lantern: this Obsidian has no secret storage yet (it came in 1.11.4). The API key an older version kept in the plugin's settings stays as it was and works now; after updating Obsidian it moves to the secret storage by itself. Changing or clearing the key in the settings removes it from the settings file.")
    : T("TeX Lantern：没能把旧的 API key 移进 Obsidian 的密钥存储，它原样留在插件设置里、这次照常用，下次启动再试。", "TeX Lantern: the old API key could not be moved to Obsidian's secret storage. It stays in the plugin's settings as it was, works now, and the move is tried again next start."), 12000);
}
