@echo off
rem Double-click to update, build and run shogi.moe on this PC (http://localhost:8787).
cd /d "%~dp0\..\.."
call git pull --ff-only
call npm ci
call npm run build || (echo Build failed & pause & exit /b 1)
node server\index.mjs
pause
