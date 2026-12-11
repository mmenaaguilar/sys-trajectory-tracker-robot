@echo off
setlocal
title Estacion de programacion - Brazo SG90
rem Abre la Estacion de programacion (http://localhost:8090) en Chrome o Edge.
rem Necesita Python 3.7 o mas nuevo. Deja esta ventana abierta mientras usas la web.
cd /d "%~dp0"

rem --- buscar Python: primero "python", despues el lanzador "py" ---
rem (el "python" de la Microsoft Store que aparece sin Python instalado no sirve: se descarta)
set "PY="
python -c "import sys" >nul 2>nul && set "PY=python"
if not defined PY py -3 -c "import sys" >nul 2>nul && set "PY=py -3"
if not defined PY goto sinpython

%PY% servidor.py 8090 --abrir
if errorlevel 1 goto error
goto fin

:sinpython
echo.
echo   No se encontro Python en esta PC.
echo.
echo   1. Instalalo desde https://www.python.org/downloads/
echo   2. En el instalador marca la casilla "Add python.exe to PATH".
echo   3. Vuelve a abrir INICIAR.bat.
echo.
pause
exit /b 1

:error
echo.
echo   La estacion no pudo arrancar (el motivo esta arriba).
echo.
pause
exit /b 1

:fin
endlocal
