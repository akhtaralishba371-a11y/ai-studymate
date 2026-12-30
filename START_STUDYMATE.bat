@echo off
setlocal
cd /d "%~dp0"
title StudyMate

if exist ".runtime\python.exe" (
    set "STUDYMATE_OPEN_BROWSER=1"
    ".runtime\python.exe" app.py
    goto :finished
)

if exist ".venv\Scripts\python.exe" goto :installed
where py >nul 2>nul
if not errorlevel 1 (
    py -3 -m venv .venv
) else (
    python -m venv .venv
)
if errorlevel 1 (
    echo.
    echo Python could not be started. Install Python 3.11 or newer,
    echo or use the complete Windows folder with its .runtime directory.
    goto :finished
)

:installed
if exist ".venv\.studymate-ready" goto :run
".venv\Scripts\python.exe" -m pip install -r requirements.txt
if errorlevel 1 goto :finished
echo ready> ".venv\.studymate-ready"

:run
set "STUDYMATE_OPEN_BROWSER=1"
".venv\Scripts\python.exe" app.py

:finished
echo.
echo StudyMate has stopped. Your saved data is in the data folder.
pause
