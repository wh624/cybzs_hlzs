@echo off
cd /d "%~dp0"
if not exist node_modules\.bin\vite.cmd call npm.cmd ci
if errorlevel 1 goto failed
call npm.cmd run dev -- --open
:failed
if errorlevel 1 pause
