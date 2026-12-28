@echo off
setlocal
pushd "%~dp0" || exit /b 1
set "NODE_BIN="
for /f "delims=" %%I in ('where.exe node.exe 2^>nul') do if not defined NODE_BIN set "NODE_BIN=%%I"
if not defined NODE_BIN if exist "%LOCALAPPDATA%\pi-node\current\node.exe" set "NODE_BIN=%LOCALAPPDATA%\pi-node\current\node.exe"
if not defined NODE_BIN goto neednode
"%NODE_BIN%" -e "require('node:sqlite')" >nul 2>&1
if errorlevel 1 goto neednode
echo Infodiff - local accounts. Keep this window open.
echo http://127.0.0.1:8794/account.html
"%NODE_BIN%" account-local.mjs --open
if errorlevel 1 pause
popd
exit /b
:neednode
echo Node.js 22.13+ with node:sqlite is required. See https://nodejs.org/
pause
popd
exit /b 1
