# Create "Animation Studio" shortcuts on the Desktop and in the Start menu.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$electron = Join-Path $root 'node_modules\electron\dist\electron.exe'
if (-not (Test-Path $electron)) { throw 'Electron is missing. Run setup.ps1 first.' }

# Remember which Node runs the server, so the shortcut works even if PATH differs.
[IO.File]::WriteAllText((Join-Path $root 'desktop\node-path.txt'), (Get-Command node).Source)

$shell = New-Object -ComObject WScript.Shell
$targets = @(
  [Environment]::GetFolderPath('Desktop'),
  (Join-Path ([Environment]::GetFolderPath('StartMenu')) 'Programs')
)
foreach ($dir in $targets) {
  $link = $shell.CreateShortcut((Join-Path $dir 'Animation Studio.lnk'))
  $link.TargetPath = $electron
  $link.Arguments = "`"$(Join-Path $root 'desktop')`""
  $link.WorkingDirectory = $root
  $link.IconLocation = (Join-Path $root 'desktop\icon.ico')
  $link.Description = 'Make narrated 3D explainer videos'
  $link.Save()
  Write-Host "Shortcut: $dir\Animation Studio.lnk"
}
