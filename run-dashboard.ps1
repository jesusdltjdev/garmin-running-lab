$projectDir = $PSScriptRoot
Set-Location $projectDir

$nodeCmd = Get-Command node.exe -ErrorAction SilentlyContinue
if ($nodeCmd) {
    $nodeExe = $nodeCmd.Source
} elseif (Test-Path "C:\Program Files\nodejs\node.exe") {
    $nodeExe = "C:\Program Files\nodejs\node.exe"
} else {
    $nodeExe = "node.exe"
}

function Test-ServerResponding {
    try {
        $res = Invoke-WebRequest -Uri "http://localhost:3333/api/summary" -UseBasicParsing -TimeoutSec 1 -ErrorAction Stop
        return ($res.StatusCode -eq 200)
    } catch {
        return $false
    }
}

# Si el servidor no responde, arrancarlo en segundo plano
if (-not (Test-ServerResponding)) {
    Start-Process -FilePath $nodeExe -ArgumentList "server.mjs" -WorkingDirectory $projectDir -WindowStyle Hidden
    
    # Esperar hasta que responda el servidor HTTP (máx 5 segundos)
    $retries = 0
    while (-not (Test-ServerResponding) -and $retries -lt 25) {
        Start-Sleep -Milliseconds 200
        $retries++
    }
}

# Abrir el navegador en el dashboard
Start-Process "http://localhost:3333"
