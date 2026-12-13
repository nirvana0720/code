@echo off
cd /d "%~dp0"
echo ============================================
echo   Building print-agent.exe
echo ============================================

call npm install
if errorlevel 1 goto :error

call npx pkg . --targets node18-win-x64 --output print-agent.exe
if errorlevel 1 goto :error

if not exist dist mkdir dist
if not exist dist\assets mkdir dist\assets
move /Y print-agent.exe dist\print-agent.exe >nul
copy /Y config.json dist\config.json >nul
copy /Y assets\logo_source.png dist\assets\logo_source.png >nul

echo.
echo Done. Files are in the dist folder:
echo   dist\print-agent.exe
echo   dist\config.json
echo   dist\assets\logo_source.png
echo.
echo Edit dist\config.json to set the real printer name before running.
pause
goto :eof

:error
echo Build failed. See errors above.
pause
