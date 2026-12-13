@echo off
cd /d %~dp0
echo ============================================
echo   Starting print-agent (dev mode)
echo ============================================
echo.
echo Do not close this window while using check-in printing.
echo.
node src\server.js
pause
