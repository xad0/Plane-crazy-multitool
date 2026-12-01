# Windows counterpart of smoke.sh: opens every screen with the release build and
# takes a picture of the desktop. Fails if the app exits or shows no window.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing, System.Windows.Forms
New-Item -ItemType Directory -Force target/screenshots | Out-Null
$env:PC_MULTITOOL_CONFIG = "$PWD/target/smoke.conf"
$failed = $false
foreach ($page in 0..6) {
    $env:PC_MULTITOOL_SCREEN = "$page"
    $app = Start-Process ./target/release/pc-multitool-desktop.exe -PassThru
    Start-Sleep -Seconds 8
    $app.Refresh()
    $area = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
    $picture = New-Object System.Drawing.Bitmap $area.Width, $area.Height
    $graphics = [System.Drawing.Graphics]::FromImage($picture)
    $graphics.CopyFromScreen($area.Location, [System.Drawing.Point]::Empty, $area.Size)
    $picture.Save("$PWD/target/screenshots/page$page.png")
    $graphics.Dispose()
    $picture.Dispose()
    if ($app.HasExited -or $app.MainWindowTitle -ne 'PC Multitool') {
        Write-Output "page ${page}: FAILED (exited: $($app.HasExited), title: '$($app.MainWindowTitle)')"
        $failed = $true
    } else {
        Write-Output "page ${page}: ok"
    }
    if (-not $app.HasExited) {
        Stop-Process -Id $app.Id -Force
        $app.WaitForExit()
    }
}
if ($failed) { exit 1 }
