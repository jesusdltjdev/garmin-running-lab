$baseDir = Split-Path $PSScriptRoot -Parent
$desktopPath = [Environment]::GetFolderPath("Desktop")
$shortcutPath = Join-Path $desktopPath "Garmin Running Lab.lnk"
$targetScript = Join-Path $baseDir "launch.vbs"
$iconPath = Join-Path $baseDir "garmin.ico"

$wshShell = New-Object -ComObject WScript.Shell
$shortcut = $wshShell.CreateShortcut($shortcutPath)
$shortcut.TargetPath = "wscript.exe"
$shortcut.Arguments = "`"$targetScript`""
$shortcut.WorkingDirectory = $baseDir
if (Test-Path $iconPath) {
    $shortcut.IconLocation = "$iconPath,0"
}
$shortcut.Description = "Abrir Garmin Running Lab (Visualizador Web y Analitica)"
$shortcut.Save()

Write-Host "Acceso directo creado en: $shortcutPath"
