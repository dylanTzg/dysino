@echo off
cd /d "%~dp0..\.."
echo The Dysino - Acces direct via la Freebox
echo Redirection TCP requise dans Freebox OS : port externe 443 vers le port 8443 de ce PC.
echo Garde cette fenetre ouverte pendant la partie.
call pnpm.cmd amis:freebox:direct
pause
