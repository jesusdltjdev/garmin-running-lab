Set WshShell = CreateObject("WScript.Shell")
Set FSO = CreateObject("Scripting.FileSystemObject")
projectDir = FSO.GetParentFolderName(WScript.ScriptFullName)
WshShell.CurrentDirectory = projectDir

' Comprobar con curl si el servidor ya esta respondiendo (ret = 0 si responde, <> 0 si esta caido)
ret = WshShell.Run("cmd /c curl.exe -s -m 1 http://localhost:3333/api/summary", 0, True)

If ret <> 0 Then
    ' Si no responde, arrancar node server.mjs en segundo plano de forma invisible
    WshShell.Run "cmd /c cd /d """ & projectDir & """ && node server.mjs", 0, False
    WScript.Sleep 1500
End If

' Abrir el navegador en el visualizador
WshShell.Run "http://localhost:3333"
