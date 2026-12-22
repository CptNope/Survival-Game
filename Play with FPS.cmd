@echo off
cd /d "%~dp0"
python preview.py --stats
if errorlevel 1 pause
