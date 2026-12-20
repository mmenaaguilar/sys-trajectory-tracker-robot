# Brazo SG90 seguidor de trayectorias

Brazo robótico de 4 servos SG90 (Arduino Uno + PCA9685) que se programa como un robot industrial:

- **Fuera de línea**, con una **estación web**: la trayectoria se diseña sobre un gemelo digital 3D, se valida (alcance, seguridad y torque de cada servo) y se manda al robot por USB.
- **En línea**, con una **consola física**: joystick, botones GUARDAR / REPRODUCIR / PARO y LED.
- **Partícula libre**: la punta deambula al azar dentro de una zona, generada en vivo por la web, y el recorrido se puede guardar como trazo.

La cinemática inversa la calcula el Arduino; la web manda coordenadas X Y Z en mm y simula exactamente lo que hará el firmware.

## Cómo usarlo

### 1. Imprimir y armar
- Piezas para imprimir: [`stl/v1/`](stl/v1/) (detalles en [`doc/docs/PIEZAS.md`](doc/docs/PIEZAS.md)).
- Cableado del PCA9685, servos y consola: [`doc/docs/GUIA_CABLEADO.html`](doc/docs/GUIA_CABLEADO.html) (abrir en el navegador) y [`doc/docs/GUIA_ESTACION.md`](doc/docs/GUIA_ESTACION.md).
- Los servos se alimentan con una fuente externa de **5 V y 3 A o más**, nunca desde el Arduino.

### 2. Subir el firmware
1. Abrir [`firmware/EstacionBrazo/EstacionBrazo.ino`](firmware/EstacionBrazo/) en el IDE de Arduino.
2. Instalar la librería **Adafruit PWM Servo Driver Library**.
3. Placa **Arduino Uno**, subir. Monitor Serie: 115200 baudios, «Nueva línea».
4. Para recalibrar los servos: [`firmware/calibracion/BrazoSG90/`](firmware/calibracion/) y [`doc/docs/CALIBRACION.md`](doc/docs/CALIBRACION.md).

### 3. Abrir la estación web
- Doble clic en [`web/INICIAR.bat`](web/). Necesita **Python 3.7 o más nuevo** (de python.org, marcando «Add python.exe to PATH»): levanta `servidor.py` y, cuando ya está escuchando, abre `http://localhost:8090` en Chrome o Edge. La ventana negra debe quedar abierta mientras se usa. Si algo falla (sin Python, puerto 8090 ocupado), la ventana muestra el motivo y no se cierra.
- Usar **Chrome o Edge** (Firefox no tiene Web Serial). Abrir `index.html` con doble clic no funciona.
- **Conectar robot**, elegir el modo en la barra superior (**Programa**, **Partícula libre** o **Joystick**) y pulsar **▶**. **⏸** frena (después ▶ reanuda) y **■** es PARO (también la tecla `Esc`). En modo **Joystick** la web solo escucha: el brazo se mueve con la consola física, se graba con «● Grabar» y el recorrido se puede guardar como trazo.
- Funciona sin internet y sin robot (en simulación).

Comandos por texto, consola física y mensajes del robot: [`doc/docs/MANUAL_USO_BRAZO.pdf`](doc/docs/MANUAL_USO_BRAZO.pdf).

## Estructura

```
├── stl/                  Piezas del brazo: STL, modelo CAD y scripts
│   ├── v1/               Las 5 piezas corregidas para el SG90 (las impresas)
│   ├── v2/               BaseArm, MidArm y GripperArm con el ajuste v2 del 3-dic
│   ├── referencia/       SG90 con horn, ensamble de verificación e imágenes (no se imprimen)
│   ├── cad/              Modelo FreeCAD del brazo ensamblado
│   └── scripts/          Python que genera y verifica las piezas
├── doc/                  Documentación
│   ├── docs/             Manual de uso (PDF), guías de cableado y de la estación,
│   │                     calibración, piezas, póster (PDF) y CONTEXTO.md
│   └── evidence/         Modelo dinámico en Python (base de los torques de la web)
├── video/                Video del proyecto
├── firmware/             Sketches de Arduino y banco de pruebas en la PC
└── web/                  Estación web (gemelo digital 3D)
```

| Carpeta | Contenido |
|---|---|
| [`stl/`](stl/) | `v1/` (piezas corregidas, ya impresas), `v2/` (ajuste v2, las genera `scripts/ajuste_v2.py` a partir de `v1/`), `referencia/` (SG90, ensamble de verificación e imágenes), `cad/` (modelo FreeCAD `Brazo_SG90.FCStd`, de donde salen las mallas de la web), `scripts/` (generación y verificación de las piezas en Python). Las mallas que usa la web están aparte, en `web/modelos/` |
| [`doc/docs/`](doc/docs/) | [`MANUAL_USO_BRAZO.pdf`](doc/docs/MANUAL_USO_BRAZO.pdf), [`GUIA_CABLEADO.html`](doc/docs/GUIA_CABLEADO.html), [`GUIA_ESTACION.md`](doc/docs/GUIA_ESTACION.md), [`CALIBRACION.md`](doc/docs/CALIBRACION.md), [`PIEZAS.md`](doc/docs/PIEZAS.md), [`ESTUDIO.md`](doc/docs/ESTUDIO.md), [`POSTER.pdf`](doc/docs/POSTER.pdf) y [`CONTEXTO.md`](doc/docs/CONTEXTO.md) (historia y decisiones del proyecto) |
| [`doc/evidence/`](doc/evidence/) | Modelo dinámico en Python: `parametros_robot.py` (masas, centros de masa e inercias), `dinamica_4gdl.py` (modelo M·q̈ + C·q̇ + G = τ, del que es copia `web/js/nucleo/dinamica.js`), `propiedades_masa_cad.py` con `mallas/` (calcula los parámetros desde el CAD) y `trayectorias_4gdl.py` (torques a lo largo de una trayectoria) |
| [`video/`](video/) | Video del proyecto (guardado con Git LFS: para bajarlo al clonar hace falta tener Git LFS instalado) |
| [`firmware/`](firmware/) | `EstacionBrazo/` (firmware actual), `calibracion/` (sketch de calibración), `anteriores/` (versiones previas, con calibración vieja), `pruebas_pc/` (firmware compilado para la PC con un Arduino simulado) |
| [`web/`](web/) | Aplicación web: `js/config.js` (configuración general), `js/nucleo/` (cinemática, simulador del firmware, dinámica, figuras, partícula libre), `js/robot/` (Web Serial y protocolo), `js/ui/` (pantalla), `modelos/` (mallas del gemelo 3D), `vendor/` (three.js) |

## Estado

**Proyecto finalizado (diciembre de 2026).** No quedan tareas pendientes.

- Probado en el robot real: calibración, rectas con vibración (`vib 1.5`), estación web (ejecutar, frenar y reanudar), partícula libre en vivo, joystick y su grabación, y L3 con el LED.
- Probado además en simulación, con el firmware compilado para la PC y un Arduino simulado.
- Cierre, limitaciones conocidas e ideas de mejora: [`doc/docs/CONTEXTO.md`](doc/docs/CONTEXTO.md), sección 0n.

## Créditos
- Diseño mecánico base: [grippybot](https://github.com/AryanMadhavVerma/grippybot) (diseño original de Roboteurs), con las piezas corregidas para el SG90 (no se usa `Finger.STL`).
- [three.js](https://threejs.org/) r170 (licencia MIT), incluido en `web/vendor/`.

