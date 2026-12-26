import { node } from "./node";
import { OsPlatform } from "./types";
import { envPath, plusFormat, run, unique } from "./shared";
import { launchPlan, windowsPlan } from "./launch";

export const windows: OsPlatform = {
  id: "windows",
  cli: true,
  touch: false,
  keyLabels: { next: "Alt+]", prev: "Alt+[", ai: "Alt+/", word: "Ctrl+→", palette: "Ctrl+P" },
  keyBindings: { next: "Alt-]", prev: "Alt-[", word: "Ctrl-ArrowRight", ai: "Alt-/" },
  formatKey: plusFormat,

  exeNames: name => [name + ".exe", name + ".cmd", name],
  // The official installer puts claude.exe in ~/.local/bin; npm puts codex.cmd in %APPDATA%\npm
  binDirs: () => [node.path().join(node.os().homedir(), ".local", "bin"), node.path().join(process.env.APPDATA ?? "", "npm")],

  async freshPath() {
    const dirs = envPath();
    const r = await run("powershell", ["-NoProfile", "-Command",
      "[Environment]::GetEnvironmentVariable('Path','User') + ';' + [Environment]::GetEnvironmentVariable('Path','Machine')"]);
    if (r.code === 0) dirs.unshift(...r.out.split(";"));
    return unique(dirs);
  },
  childEnv: () => process.env,
  // A .cmd runs inside cmd.exe, where kill() would only stop cmd.exe: take the whole tree down
  killTree(child) {
    if (child.pid) node.cp().spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { windowsHide: true });
  },
  launch(command, args, o) {
    const dirs = unique([...windows.binDirs(), ...(o.env.PATH ?? o.env.Path ?? "").split(";")]);
    return launchPlan(windowsPlan(command, args, dirs, p => node.fs().existsSync(p)), o);
  },

  install: {
    claude: "irm https://claude.ai/install.ps1 | iex",          // code.claude.com/docs/en/setup
    codex: "irm https://chatgpt.com/codex/install.ps1 | iex",   // github.com/openai/codex README
  },
  quoteExe: exe => `& '${exe.replace(/'/g, "''")}'`,

  openTerminal(command, zh) {
    const say = zh
      ? { run: "正在运行（官方命令）：", wait: "下载时可能没有进度显示，请稍等 1～2 分钟，不要关闭窗口。", ok: "完成。回到 Obsidian 点「检测」。", bad: "没有成功，请把上面的信息截图。", close: "按回车关闭窗口" }
      : { run: "Running (official command):", wait: "Downloads may show no progress; give it 1-2 minutes.", ok: "Done. Back in Obsidian, click Check again.", bad: "It did not succeed; please screenshot the output above.", close: "Press Enter to close" };
    const ps = `$Host.UI.RawUI.WindowTitle = 'TeX Lantern'
Set-Location $HOME
Write-Host '${say.run}' -ForegroundColor Cyan
Write-Host '  ${command.replace(/'/g, "''")}'
Write-Host '${say.wait}' -ForegroundColor DarkGray
Write-Host ''
$ok = $true
try { ${command}; if ($LASTEXITCODE -and $LASTEXITCODE -ne 0) { $ok = $false } } catch { Write-Host $_ -ForegroundColor Red; $ok = $false }
if (-not $?) { $ok = $false }
Write-Host ''
if ($ok) { Write-Host '${say.ok}' -ForegroundColor Green } else { Write-Host '${say.bad}' -ForegroundColor Red }
Read-Host '${say.close}'`;
    // -EncodedCommand avoids every quoting problem between cmd, start and PowerShell
    const encoded = Buffer.from(ps, "utf16le").toString("base64");
    node.cp().spawn("cmd.exe", ["/c", `start "TeX Lantern" powershell -NoProfile -ExecutionPolicy Bypass -EncodedCommand ${encoded}`],
      { detached: true, windowsHide: false, windowsVerbatimArguments: true }).unref();
  },
};
