$ErrorActionPreference = "Continue"

Write-Host "=================================================" -ForegroundColor Cyan
Write-Host "   Login Garmin Connect para Antigravity MCP" -ForegroundColor Cyan
Write-Host "=================================================" -ForegroundColor Cyan
Write-Host "Tus credenciales NO se guardaran en ningun archivo."
Write-Host "Solo se guardaran los tokens de sesion OAuth en:`n$HOME\.garmin-mcp`n" -ForegroundColor Yellow

$email = Read-Host "Introduce tu Email de Garmin"
$sec = Read-Host "Introduce tu Password de Garmin" -AsSecureString
$plainPw = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec))

# Limpiar tokens anteriores
Remove-Item "$HOME\.garmin-mcp\oauth*_token.json" -ErrorAction SilentlyContinue

$env:GARMIN_EMAIL = $email
$env:GARMIN_PASSWORD = $plainPw

$scriptPath = Join-Path $PSScriptRoot "garmin-login.mjs"
node $scriptPath

# Limpiar contraseña de la memoria
Remove-Item Env:GARMIN_PASSWORD -ErrorAction SilentlyContinue
$plainPw = $null

Write-Host "`nPresiona cualquier tecla o Enter para salir..." -ForegroundColor Green
Read-Host | Out-Null
