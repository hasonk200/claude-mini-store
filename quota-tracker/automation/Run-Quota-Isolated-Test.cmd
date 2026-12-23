@echo off
setlocal
cd /d "%~dp0"
set QUOTA_ISOLATED_QA=1
node tests/one-click-live.mjs
set ERR=%ERRORLEVEL%
echo Test only - no production writes.
pause
exit /b %ERR%
