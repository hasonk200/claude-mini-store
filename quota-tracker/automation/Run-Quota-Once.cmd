@echo off
setlocal
cd /d "%~dp0"
node cli.mjs one-click
set ERR=%ERRORLEVEL%
if not "%ERR%"=="0" echo Quota stopped; check the existing receipt before trying again.
pause
exit /b %ERR%
