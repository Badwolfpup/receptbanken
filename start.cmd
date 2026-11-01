@echo off
REM Double-click this file to open the recipe bank.
REM
REM Deliberately ASCII-only. cmd.exe tracks its position in this file by byte
REM offset, and "chcp" below changes how those bytes are decoded -- with any
REM multi-byte character present, parsing shifts and the next line gets mangled.
REM The Swedish text lives in start.ps1, which handles it fine.
REM
REM -ExecutionPolicy Bypass is needed because unsigned scripts are blocked.
chcp 65001 >nul
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start.ps1"
if errorlevel 1 pause
