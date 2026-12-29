@echo off
setlocal
cd /d "%~dp0care" || goto failed
echo Opening HypertensionCare AI. Keep this window open during your demo.
if exist ".venv\Scripts\python.exe" (
    ".venv\Scripts\python.exe" launch.py %*
) else (
    where py >nul 2>&1
    if errorlevel 1 (
        python launch.py %*
    ) else (
        py -3 launch.py %*
    )
)
if not errorlevel 1 exit /b 0
:failed
echo Startup failed. Review the error above and check care\README.md.
pause
exit /b 1
