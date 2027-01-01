@echo off
echo The Dysino - Autorisation Windows pour le port TCP 8443
powershell.exe -NoProfile -File "%~dp0Configurer-Freebox.ps1"
if errorlevel 1 (
    echo La regle de pare-feu reste a configurer.
    pause
    exit /b 1
)
echo Dans Freebox OS, redirige TCP 443 vers le port 8443 de ce PC.
start "" "http://mafreebox.freebox.fr"
pause
