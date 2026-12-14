@echo off
title OmniBridge Laptop Helper (Meet-ASUS-Laptop)
cd /d "%~dp0host-agent"
echo Starting OmniBridge Laptop Helper in your active Windows Desktop...
echo Keep this window open while controlling your laptop from your phone.
echo.
node src/index.js
pause
