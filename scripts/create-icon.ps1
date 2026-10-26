Add-Type -AssemblyName System.Drawing

$size = 64
$bmp = New-Object System.Drawing.Bitmap $size, $size
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias

# Background dark rounded box
$bgColor = [System.Drawing.Color]::FromArgb(16, 22, 34)
$bgBrush = New-Object System.Drawing.SolidBrush $bgColor
$g.FillRectangle($bgBrush, 0, 0, $size, $size)

# Neon green circle border
$greenColor = [System.Drawing.Color]::FromArgb(34, 197, 94)
$penBorder = New-Object System.Drawing.Pen $greenColor, 3
$g.DrawEllipse($penBorder, 4, 4, 56, 56)

# Pulse / Running electrocardiogram line
$cyanColor = [System.Drawing.Color]::FromArgb(6, 182, 212)
$penLine = New-Object System.Drawing.Pen $cyanColor, 3
$penLine.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
$penLine.EndCap = [System.Drawing.Drawing2D.LineCap]::Round

$points = @(
    (New-Object System.Drawing.Point 10, 32),
    (New-Object System.Drawing.Point 20, 32),
    (New-Object System.Drawing.Point 26, 16),
    (New-Object System.Drawing.Point 34, 48),
    (New-Object System.Drawing.Point 40, 26),
    (New-Object System.Drawing.Point 46, 32),
    (New-Object System.Drawing.Point 54, 32)
)
$g.DrawLines($penLine, $points)

# Central dot
$dotBrush = New-Object System.Drawing.SolidBrush $greenColor
$g.FillEllipse($dotBrush, 24, 14, 4, 4)

$g.Dispose()

# Save as ICO
$hIcon = $bmp.GetHicon()
$icon = [System.Drawing.Icon]::FromHandle($hIcon)
$baseDir = Split-Path $PSScriptRoot -Parent
$iconPath = Join-Path $baseDir "garmin.ico"
$fs = New-Object System.IO.FileStream $iconPath, ([System.IO.FileMode]::Create)
$icon.Save($fs)
$fs.Close()
$icon.Dispose()
$bmp.Dispose()
Write-Host "garmin.ico creado con exito!"
