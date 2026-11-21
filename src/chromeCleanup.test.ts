import assert from "assert";
import path from "path";
import os from "os";
import { execFileSync } from "child_process";
import { cleanupScript } from "./chromeCleanup";

assert.throws(() => cleanupScript(os.tmpdir()));
assert.throws(() => cleanupScript(path.join(os.tmpdir(), "ordinary-chrome")));
const directory = path.join(os.tmpdir(), "fc2-selenium-chrome-at-mick-123-456-0");
const script = cleanupScript(directory);
// Parse the complete production script without running it. Test only its matcher:
// no process enumeration or termination is performed here.
const validation = `
$tokens = $null; $errors = $null
[void][System.Management.Automation.Language.Parser]::ParseInput(
  [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${Buffer.from(script).toString("base64")}')),
  [ref]$tokens, [ref]$errors)
if ($errors.Count) { throw 'Cleanup script syntax error' }
` + script.slice(0, script.indexOf("foreach ($candidate")) + `
$valid = @(
  ('chrome.exe --user-data-dir=' + $profilePath),
  ('chrome.exe "--user-data-dir=' + $profilePath + '" --test'),
  ('chrome.exe --user-data-dir="' + $profilePath + '" --test')
)
foreach ($line in $valid) { if ($line -notmatch $pattern) { throw 'Owned profile missed' } }
$invalid = @(
  'chrome.exe --profile-directory=Default',
  ('chrome.exe --user-data-dir=' + $profilePath + '-other'),
  ('chrome.exe --user-data-dir=' + $profilePath.Replace('at-mick', 'tetsuwan-genshi')),
  ('chrome.exe --user-data-dir=' + $profilePath.Replace('-123-', '-999-'))
)
foreach ($line in $invalid) { if ($line -match $pattern) { throw 'Unrelated profile matched' } }
Write-Output 'PASS: cleanup syntax, quoted paths, other profiles and concurrent crawls excluded'
`;
if (process.platform === "win32") {
  console.log(execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-EncodedCommand",
    Buffer.from(validation, "utf16le").toString("base64")], { encoding: "utf8", timeout: 10000 }));
}
