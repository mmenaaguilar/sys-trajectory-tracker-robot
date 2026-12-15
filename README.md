# Brazo SG90 seguidor de trayectorias

Brazo robótico de 4 servos SG90 (Arduino Uno + PCA9685) que se programa como un robot industrial:

- **Fuera de línea**, con una **estación web**: la trayectoria se diseña sobre un gemelo digital 3D, se valida (alcance, seguridad y torque de cada servo) y se manda al robot por USB.
- **En línea**, con una **consola física**: joystick, botones GUARDAR / REPRODUCIR / PARO y LED.
- **Partícula libre**: la punta deambula al azar dentro de una zona, generada en vivo por la web, y el recorrido se puede guardar como trazo.

La cinemática inversa la calcula el Arduino; la web manda coordenadas X Y Z en mm y simula exactamente lo que hará el firmware.

## Cómo usarlo

### 1. Imprimir y armar
- Piezas para imprimir: [`hardware/stl/`](hardware/stl/) (detalles en [`docs/PIEZAS.md`](docs/PIEZAS.md)).
- Cableado del PCA9685, servos y consola: [`docs/GUIA_CABLEADO.html`](docs/GUIA_CABLEADO.html) (abrir en el navegador) y [`docs/GUIA_ESTACION.md`](docs/GUIA_ESTACION.md).
- Los servos se alimentan con una fuente externa de **5 V y 3 A o más**, nunca desde el Arduino.

### 2. Subir el firmware
1. Abrir [`firmware/EstacionBrazo/EstacionBrazo.ino`](firmware/EstacionBrazo/) en el IDE de Arduino.
2. Instalar la librería **Adafruit PWM Servo Driver Library**.
3. Placa **Arduino Uno**, subir. Monitor Serie: 115200 baudios, «Nueva línea».
4. Para recalibrar los servos: [`firmware/calibracion/BrazoSG90/`](firmware/calibracion/) y [`docs/CALIBRACION.md`](docs/CALIBRACION.md).

### 3. Abrir la estación web
- Doble clic en [`web/INICIAR.bat`](web/). Necesita **Python 3.7 o más nuevo** (de python.org, marcando «Add python.exe to PATH»): levanta `servidor.py` y, cuando ya está escuchando, abre `http://localhost:8090` en Chrome o Edge. La ventana negra debe quedar abierta mientras se usa. Si algo falla (sin Python, puerto 8090 ocupado), la ventana muestra el motivo y no se cierra.
- Usar **Chrome o Edge** (Firefox no tiene Web Serial). Abrir `index.html` con doble clic no funciona.
- **Conectar robot**, elegir el modo en la barra superior (**Programa** o **Partícula libre**) y pulsar **▶**. **⏸** frena (después ▶ reanuda) y **■** es PARO (también la tecla `Esc`).
- Funciona sin internet y sin robot (en simulación).

Comandos por texto, consola física y mensajes del robot: [`docs/MANUAL_USO_BRAZO.pdf`](docs/MANUAL_USO_BRAZO.pdf).

## Estructura

| Carpeta | Contenido |
|---|---|
| [`web/`](web/) | Aplicación web: `js/config.js` (configuración general), `js/nucleo/` (cinemática, simulador del firmware, dinámica, figuras, partícula libre), `js/robot/` (Web Serial y protocolo), `js/ui/` (pantalla), `modelos/` (mallas del gemelo 3D), `vendor/` (three.js) |
| [`firmware/`](firmware/) | `EstacionBrazo/` (firmware actual), `calibracion/` (sketch de calibración), `anteriores/` (versiones previas, con calibración vieja), `pruebas_pc/` (firmware compilado para la PC con un Arduino simulado) |
| [`hardware/`](hardware/) | `stl/` y `stl_v2/` (piezas), `cad/` (modelo FreeCAD), `referencia/` (SG90 y ensamble de verificación), `scripts/` (generación y verificación de las piezas en Python) |
| [`evidence/`](evidence/) | Modelo dinámico en Python (de ahí salen los parámetros de la web), simulaciones y ensayos |
| [`docs/`](docs/) | Guías, manual, calibración, piezas y [`CONTEXTO.md`](docs/CONTEXTO.md) (historia y decisiones del proyecto) |

## Estado

- Probado en el robot: calibración, movimiento base (ParticulaLibre) y rectas con vibración (`vib 1.5`).
- Probado en simulación y con un Arduino simulado: estación web, reanudar, partícula libre en vivo y grabación del recorrido.
- Pendiente en el robot real: medir la precisión de la recta, sentido del joystick, L3 con el LED. Ver [`docs/CONTEXTO.md`](docs/CONTEXTO.md) (secciones 0i–0k).

## Créditos
- Diseño mecánico base: [grippybot](https://github.com/AryanMadhavVerma/grippybot) (diseño original de Roboteurs), con las piezas corregidas para el SG90 (no se usa `Finger.STL`).
- [three.js](https://threejs.org/) r170 (licencia MIT), incluido en `web/vendor/`.

## Referencias
* [Ver Póster del Proyecto (Google Drive)](https://drive.google.com/drive/folders/1BbP2yb0iZFzvT7nsmSK48QcmoOxOI1Z0?usp=sharing)

