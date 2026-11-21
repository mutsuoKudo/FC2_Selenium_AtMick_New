import { execFile } from "child_process";
import { promisify } from "util";
import path from "path";
import os from "os";

const run = promisify(execFile);

export function cleanupScript(directory: string): string {
  const resolved = path.resolve(directory);
  if (path.dirname(resolved) !== path.resolve(os.tmpdir()) ||
      !/^fc2-selenium-chrome-(at-mick|tetsuwan-genshi)-\d+-\d+-\d+$/.test(path.basename(resolved))) {
    throw new Error("Refusing cleanup of non-crawler Chrome profile");
  }
  // Encode the value instead of interpolating a path into PowerShell syntax.
  const encoded = Buffer.from(resolved, "utf8").toString("base64");
  return `
$ErrorActionPreference = 'Stop'
$profilePath = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${encoded}'))
$escaped = [regex]::Escape($profilePath)
$pattern = '(?:^|\\s)(?:"--user-data-dir=' + $escaped + '"|--user-data-dir="' + $escaped + '"|--user-data-dir=' + $escaped + ')(?=\\s|$)'
function Find-OwnedChrome {
  @(Get-CimInstance Win32_Process -Filter "Name = 'chrome.exe'" | Where-Object {
    $_.CommandLine -and $_.CommandLine -match $pattern -and $_.CommandLine -notmatch '(?:^|\\s)--type='
  })
}
foreach ($candidate in (Find-OwnedChrome)) {
  $current = Get-CimInstance Win32_Process -Filter ("ProcessId = " + $candidate.ProcessId)
  if ($current -and $current.Name -eq 'chrome.exe' -and $current.CreationDate -eq $candidate.CreationDate -and $current.CommandLine -match $pattern) {
    & "$env:SystemRoot\\System32\\taskkill.exe" /PID $current.ProcessId /T /F | Out-Null
    if ($LASTEXITCODE -ne 0 -and (Find-OwnedChrome).Count -gt 0) { throw 'Owned Chrome process termination failed' }
  }
}
if ((Find-OwnedChrome).Count -gt 0) { throw 'Owned Chrome is still running' }
`;
}

export async function cleanupChromeProfile(directory: string) {
  if (process.platform !== "win32") return;
  const script = cleanupScript(directory);
  await run("powershell.exe", ["-NoProfile", "-NonInteractive", "-EncodedCommand",
    Buffer.from(script, "utf16le").toString("base64")], {
    windowsHide: true, timeout: 20000, maxBuffer: 1024 * 1024,
  });
}
