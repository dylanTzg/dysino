@echo off
cd /d "%~dp0"
echo The Dysino - Le jeu sera public via Cloudflare, sans compte et sans limite de duree.
call pnpm amis:cloudflare
pause
