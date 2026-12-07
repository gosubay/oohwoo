@echo off
rem Starts the local game server (tools/serve.py) and opens the game.
rem The server never lets the browser keep an old copy, and saves each run into debug-logs.
cd /d "%~dp0"
start "" http://localhost:8080/index.html
python tools\serve.py 8080
if errorlevel 1 pause
