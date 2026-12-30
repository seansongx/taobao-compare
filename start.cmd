@echo off
cd /d "%~dp0"
where node >nul 2>nul && goto node
where fnm >nul 2>nul && goto fnm
echo Node.js not found. Install it from https://nodejs.org/
goto end
:node
node server.js
goto end
:fnm
fnm exec --using=default node server.js
:end
pause
