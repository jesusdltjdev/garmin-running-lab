@echo off
set CSC=C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe
cd /d "%~dp0\.."

echo Compilando ejecutables nativos para Garmin Running Lab...

echo [1/5] Compilando Garmin Running Lab.exe ...
"%CSC%" /nologo /target:winexe /optimize+ /r:System.Windows.Forms.dll,System.Drawing.dll /win32icon:garmin.ico /out:"Garmin Running Lab.exe" launcher_src\GarminRunningLab.cs
if %errorlevel% neq 0 goto :error

echo [2/5] Compilando Sincronizar Garmin.exe ...
"%CSC%" /nologo /target:exe /optimize+ /win32icon:garmin.ico /out:"Sincronizar Garmin.exe" launcher_src\SincronizarGarmin.cs
if %errorlevel% neq 0 goto :error

echo [3/5] Compilando Detener Servidor.exe ...
"%CSC%" /nologo /target:winexe /optimize+ /r:System.Windows.Forms.dll,System.Drawing.dll,System.Management.dll /win32icon:garmin.ico /out:"Detener Servidor.exe" launcher_src\DetenerServidor.cs
if %errorlevel% neq 0 goto :error

echo [4/5] Compilando Probar Conexion Garmin.exe ...
"%CSC%" /nologo /target:exe /optimize+ /win32icon:garmin.ico /out:"Probar Conexion Garmin.exe" launcher_src\ProbarConexionGarmin.cs
if %errorlevel% neq 0 goto :error

echo [5/5] Compilando Sincronizar Entre PCs.exe ...
"%CSC%" /nologo /target:exe /optimize+ /win32icon:garmin.ico /out:"Sincronizar Entre PCs.exe" launcher_src\CambiarDePC.cs
if %errorlevel% neq 0 goto :error

echo.
echo Desplegando en el Escritorio del usuario...
if exist "%USERPROFILE%\Desktop" (
    copy /y "Garmin Running Lab.exe" "%USERPROFILE%\Desktop\Garmin Running Lab.exe" >nul
    echo [OK] Copiado Garmin Running Lab.exe en %USERPROFILE%\Desktop\
)

echo.
echo Todos los ejecutables se compilaron y desplegaron con exito.
exit /b 0

:error
echo ERROR en la compilacion.
exit /b 1
