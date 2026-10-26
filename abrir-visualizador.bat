@echo off
title Garmin Running Lab
cd /d "%~dp0"

echo [1/2] Verificando estado del servidor en http://localhost:3333 ...
curl.exe -s -m 1 http://localhost:3333/api/summary >nul 2>&1
if %errorlevel% neq 0 (
    echo [2/2] Servidor apagado. Iniciando en segundo plano...
    where node >nul 2>&1
    if %errorlevel% equ 0 (
        start /b "" node server.mjs
    ) else if exist "C:\Program Files\nodejs\node.exe" (
        start /b "" "C:\Program Files\nodejs\node.exe" server.mjs
    ) else (
        echo ERROR: Node.js no encontrado en PATH ni en Archivos de Programa.
        pause
        exit /b 1
    )
    timeout /t 2 /nobreak >nul
) else (
    echo [2/2] Servidor ya activo.
)

echo Abriendo navegador web...
start http://localhost:3333
