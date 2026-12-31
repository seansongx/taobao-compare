@echo off
cd /d "%~dp0"
where node >nul 2>nul && goto node
where fnm >nul 2>nul && goto fnm
echo Node.js not found. Install it from https://nodejs.org/
goto failed
:node
node launch.js || goto failed
exit /b 0
:fnm
fnm exec --using=default node launch.js || goto failed
exit /b 0
:failed
pause
exit /b 1
