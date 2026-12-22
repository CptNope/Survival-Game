@echo off
cd /d "%~dp0"
python preview.py --models
if errorlevel 1 pause
