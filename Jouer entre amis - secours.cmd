@echo off
cd /d "%~dp0"
echo The Dysino - Le jeu sera public via localhost.run pendant cette session.
call pnpm build && node amis.mjs --localhost-run
pause
