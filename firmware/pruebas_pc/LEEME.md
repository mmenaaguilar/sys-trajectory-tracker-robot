# Pruebas en la PC (sin robot)

Compila `EstacionBrazo.ino` para la PC con un Arduino simulado (`mock/`).

El simulador reproduce:
- el reloj real;
- el buffer serie de 63 bytes a 115200 baudios;
- el tiempo de cálculo estimado del Uno.

Uso:
- `build.sh`: copia el sketch, agrega los costos de cálculo y compila `sim.exe` (C++17; se usó `zig c++`).
- `sim.exe guion.txt salida.csv`: corre un guion (`consola.txt`, `tray.txt`, `paro.txt`…) y guarda ángulos y LED cada 20 ms. `analizar.py` revisa el CSV.
- `sim.exe --vivo`: stdin/stdout hacen de puerto serie, en tiempo real.
- `bun web_vs_firmware.mjs [completo|paro|frenar|consola]`: conecta `estacion_web/js/robot/serie.js` a `sim.exe --vivo` y ejecuta la misma secuencia que el botón «Ejecutar en el robot».

Las rutas dentro de los scripts son las de la PC donde se armó: hay que ajustarlas.

- **Requisitos para compilar `sim.exe`:** `build.sh` usa `zig c++` a través de un entorno de Python en `firmware/venv/` (`python -m venv firmware/venv` y `firmware/venv/Scripts/pip install ziglang`). Las rutas son relativas al repositorio.
