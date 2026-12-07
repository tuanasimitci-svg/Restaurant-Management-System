@echo off
setlocal
cd /d "%~dp0"
if "%~1"=="" (
 echo Usage: START_TURQUOISE.cmd "C:\PRIVATE\turquoise.env"
 exit /b 2
)
if not exist ".venv\Scripts\python.exe" (
 echo Create .venv and install backend\requirements.txt as described in README.md first.
 exit /b 2
)
set PYTHONDONTWRITEBYTECODE=1
".venv\Scripts\python.exe" tools\run_project.py --env-file "%~1" --port 5002
