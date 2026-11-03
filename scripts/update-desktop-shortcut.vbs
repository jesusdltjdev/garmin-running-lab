Set WshShell = CreateObject("WScript.Shell")
Set FSO = CreateObject("Scripting.FileSystemObject")
baseDir = FSO.GetParentFolderName(FSO.GetParentFolderName(WScript.ScriptFullName))
desktopPath = WshShell.SpecialFolders("Desktop")
shortcutPath = desktopPath & "\Garmin Running Lab.lnk"
targetExe = baseDir & "\Garmin Running Lab.exe"
iconPath = baseDir & "\garmin.ico"

Set shortcut = WshShell.CreateShortcut(shortcutPath)
shortcut.TargetPath = targetExe
shortcut.WorkingDirectory = baseDir
If FSO.FileExists(iconPath) Then
    shortcut.IconLocation = iconPath & ",0"
End If
shortcut.Description = "Iniciar Cortex Run — Garmin Running Lab v2.5"
shortcut.Save

WScript.Echo "Acceso directo creado en: " & shortcutPath
