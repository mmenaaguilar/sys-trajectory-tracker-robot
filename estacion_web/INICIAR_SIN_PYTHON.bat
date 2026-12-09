@echo off
rem Abre la Estacion de programacion en Chrome o Edge (http://localhost:8090) SIN Python:
rem usa servidor.ps1 (PowerShell, viene con Windows). Deja esta ventana abierta mientras la usas.
cd /d "%~dp0"
start "" http://localhost:8090
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0servidor.ps1" -Carpeta "%~dp0." -Puerto 8090
