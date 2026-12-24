@echo off
setlocal
cd /d "%~dp0ontime\ai" || exit /b 1
echo OnTime AI ONLY. No command below sets IAM, deploys Firestore rules, enables Gemini, or contacts Muse.
echo Read ai/docs/DEPLOY.md. Do not proceed without separately approving deployment and verifying BOTH projects.
if /i not "%~1"=="reviewed-deploy" (
  echo Safe default: no deployment. After review, run Deploy-OnTime-AI.bat reviewed-deploy
  exit /b 2
)
where firebase >nul 2>nul || (echo Install/review the Firebase CLI first. & exit /b 1)
set /p "ACK=Enter the exact deployment project ID to continue: "
if not "%ACK%"=="dicky-orbit-notes-2026" exit /b 1
call npm ci --ignore-scripts || exit /b 1
call npm run check || exit /b 1
set "TZ=America/Toronto"
node --import tsx --test "test/*.test.ts" || exit /b 1
call npm run build || exit /b 1
if not exist lib\index.js exit /b 1
rem Scoped codebase + function; never add --force or use an unqualified firebase deploy.
call firebase deploy --config firebase.deploy.json --project dicky-orbit-notes-2026 --only functions:ontime-ai:ontimeApi
exit /b %errorlevel%

