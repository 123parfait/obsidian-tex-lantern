// The project folder, from a script's import.meta.url. fileURLToPath (not URL.pathname) so that Windows paths with a
// drive letter and spaces work: "file:///D:/My%20Notes/TeX%20Lantern/…" → "D:\My Notes\TeX Lantern\…".
import { fileURLToPath } from "url";
import { posix, win32 } from "path";

/** windows: read the URL as a Windows path (defaults to this computer's kind; tests pass it to check both). */
export function projectRoot(metaUrl, windows = process.platform === "win32") {
  const p = windows ? win32 : posix;
  return p.resolve(p.dirname(fileURLToPath(metaUrl, { windows })), "..");
}
