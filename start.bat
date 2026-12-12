@echo off
rem MUJDOOM - spusteni (Windows), nepotrebuje Python
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0serve.ps1" -Root "%~dp0game" -Port 8765
