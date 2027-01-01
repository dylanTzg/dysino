@echo off
cd /d "%~dp0..\.." || exit /b 1
if not exist "server\.wallets" exit /b 1
echo stop>"server\.wallets\freebox.stop"
echo Arret demande pour The Dysino - Freebox direct.
