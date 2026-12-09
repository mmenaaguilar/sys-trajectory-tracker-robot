#!/bin/sh
# copia el sketch, agrega el costo de calculo del Uno a kin.h y compila para la PC
set -e
H=$(dirname "$0"); SK="$H/../EstacionBrazo"   # el sketch, relativo a esta carpeta
mkdir -p "$H/build"; cp "$SK"/EstacionBrazo.ino "$SK"/consola.h "$H/build/"
python - "$SK/kin.h" "$H/build/kin.h" <<'PY'
import sys
s=open(sys.argv[1]).read()
s=s.replace('inline int todas(float x, float y, float z, float phi, float sols[4][4]) {','inline int todas(float x, float y, float z, float phi, float sols[4][4]) {\n  SIM_COSTO(6000);')
s=s.replace('inline bool seguro(const float q[4]) {','inline bool seguro(const float q[4]) {\n  SIM_COSTO(700);')
s=s.replace('inline void fk(const float q[4], float p[3]) {','inline void fk(const float q[4], float p[3]) {\n  SIM_COSTO(400);')
assert s.count('SIM_COSTO')==3
open(sys.argv[2],'w').write(s)
PY
"$H/../venv/Scripts/python.exe" -m ziglang c++ -std=c++17 -O2 -w -I "$H/mock" -I "$H/build" "$H/sim_main.cpp" -o "$H/sim.exe"
echo compilado
