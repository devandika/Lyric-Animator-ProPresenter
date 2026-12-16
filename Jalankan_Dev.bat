@echo off
title ProPresenter Lyric Animator (DEV Hot Reload)
cd /d "%~dp0"

echo ========================================================
echo   ProPresenter Lyric Animator — MODE DEV (Hot Reload)
echo   Perubahan di src/ otomatis update tanpa tutup aplikasi!
echo ========================================================
echo.

set "VITE_DEV_SERVER_URL=http://localhost:5173"

echo [1/2] Menyalakan Vite Dev Server di %VITE_DEV_SERVER_URL% ...
start "Vite Dev Server - Lyric Animator" /min cmd /c "npm run dev -- --port 5173 --strictPort"

echo Menunggu Vite Dev Server siap...
powershell -NoProfile -Command "$ok = $false; for ($i = 0; $i -lt 40; $i++) { try { $r = Invoke-WebRequest -Uri 'http://localhost:5173' -UseBasicParsing -TimeoutSec 1; if ($r.StatusCode -eq 200) { $ok = $true; break } } catch {} Start-Sleep -Milliseconds 300 }; if (-not $ok) { exit 1 }"
if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] Vite Dev Server gagal menyala di port 5173.
    pause
    exit /b 1
)

echo [2/2] Membuka Electron dengan Hot Reload aktif...
if exist "node_modules\electron\dist\electron.exe" (
    "node_modules\electron\dist\electron.exe" "electron\main.cjs"
) else (
    call npx electron .
)

echo.
echo Aplikasi ditutup. Menutup Vite Dev Server...
taskkill /FI "WINDOWTITLE eq Vite Dev Server - Lyric Animator*" /T /F >nul 2>&1
exit
