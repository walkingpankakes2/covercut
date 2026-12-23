@echo off
setlocal
set "COVERCUT_FILE=%~dp0..\Covercut.html"
if not exist "%COVERCUT_FILE%" goto :missing
powershell.exe -NoProfile -NonInteractive -Command ^
 "$ErrorActionPreference='Stop';" ^
 "$uri=([Uri]::new((Get-Item -LiteralPath $env:COVERCUT_FILE).FullName)).AbsoluteUri;" ^
 "$roots=@([Environment]::GetFolderPath('ProgramFilesX86'),[Environment]::GetFolderPath('ProgramFiles'),[Environment]::GetFolderPath('LocalApplicationData'));" ^
 "foreach($sub in @('Microsoft\Edge\Application\msedge.exe','Google\Chrome\Application\chrome.exe')){ foreach($root in $roots){if($root){$browser=Join-Path $root $sub; if(Test-Path -LiteralPath $browser -PathType Leaf){Start-Process -FilePath $browser -ArgumentList ('--app='+[char]34+$uri+[char]34); exit 0}}}}; exit 1"
if not errorlevel 1 exit /b 0
echo Open Covercut.html in Chrome or Microsoft Edge.
pause
exit /b 1
:missing
echo Extract the complete ZIP first, then open Covercut.html in Chrome or Edge.
pause
exit /b 1
