@echo off
rem Abre la Estacion de programacion en Chrome o Edge (http://localhost:8090).
rem Necesita Python. Deja esta ventana abierta mientras la usas.
cd /d "%~dp0"
start "" http://localhost:8090
python servidor.py 8090
