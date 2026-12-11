# Estación de programación del brazo SG90 — guía de armado, uso y presentación

El brazo se programa como un robot industrial, de dos formas:

- **En línea, con la consola física (teach pendant).** El joystick mueve la punta. «Guardar» memoriza el punto y «Reproducir» recorre los puntos en bucle, sin PC.
- **Fuera de línea, con la estación web.** La trayectoria se diseña sobre un gemelo digital 3D, como en RoboDK o RobotStudio. Ahí se valida (alcance, seguridad y torque de cada servo) y después se envía al robot por USB.

Es lo mismo que se hace en una celda de pegado o sellado: la trayectoria sale del modelo CAD de la pieza y se prueba en simulación antes de mover el robot real. Para la demostración se agrega *light painting*: un LED en la punta y una foto de exposición larga muestran la trayectoria «dibujada» en el aire.

## 1. Qué hay en cada carpeta

| Carpeta / archivo | Qué es |
|---|---|
| `firmware/EstacionBrazo/` | Sketch del Arduino Uno (`EstacionBrazo.ino`, `kin.h`, `consola.h`). Reemplaza a `ParticulaLibre` |
| `web/INICIAR.bat` | Doble clic: abre la estación web en el navegador |
| `web/` | La aplicación web completa. Funciona **sin internet**: three.js viene incluido en `vendor/` |
| `web/programa_demo.json` | Programa de la demo: corazón + borde de la pieza. Se carga con «Abrir…» |
| `web/modelos/marco_parabrisas.stl` | Pieza de ejemplo para la demo «seguir el borde» (90 × 60 × 35 mm). Hay que imprimirla |

## 2. Cableado de la consola

> **Versión visual, paso a paso:** abrir **`GUIA_CABLEADO.html`** (doble clic, se abre en el navegador). Muestra el Arduino, la protoboard, el PCA9685 con su fuente y los servos, en qué columna va cada cable y una prueba al final.

El PCA9685 y los servos quedan **igual que antes** (I2C en A4/A5, fuente de 5 V aparte). La consola se arma en la protoboard:

| Elemento | Conexión |
|---|---|
| Joystick VRx | A2 |
| Joystick VRy | A3 |
| Joystick SW (clic) | D4 |
| Joystick +5V / GND | 5V / GND del Arduino |
| Pulsador **PARO** | D2 ↔ GND |
| Pulsador **GUARDAR** | D3 ↔ GND |
| Pulsador **REPRODUCIR** | D5 ↔ GND |
| LED «plano horizontal» | D8 → resistencia 220–330 Ω → LED → GND |
| LED «plano vertical» | D9 → resistencia → LED → GND |
| LED «reproduciendo» | D10 → resistencia → LED → GND |
| **LED de la punta** | D11 → resistencia → LED → GND (cable largo por el brazo) |

- Los pulsadores van directo a GND, sin resistencias: el Arduino usa sus resistencias internas (`INPUT_PULLUP`).
- El LED tiene polaridad: la pata larga (+) va hacia la resistencia y la corta (−) a GND.
- **Cable del LED de la punta:** dos cables finos pegados a lo largo del brazo, con **holgura en cada articulación** (doblar el brazo a mano en todo su recorrido antes de pegarlos). Un LED blanco o de color muy brillante se ve mejor en la foto.
- Todo es opcional. Sin joystick (VRx y VRy al aire) el sketch lo detecta, lo desactiva y funciona igual por USB.
- **El joystick debe estar quieto al encender o reiniciar el Arduino**, porque en ese momento se mide su centro. Si se toca, el sketch dice «Sin joystick» y hay que reiniciar.

## 3. Antes de subir el firmware

1. **Medir L3.** Es la distancia desde el eje del servo de la muñeca hasta el LED, en mm, con el brazo recto. Se cambia en `EstacionBrazo.ino`:
   ```cpp
   #define L3_PUNTA 89.1f   // 89.1 = punta del gancho de GripperArm; poner la medida al LED
   ```
   La web lo lee sola del robot al conectarse (`#INFO L3 …`) y ajusta el gemelo 3D.
2. Librería: **Adafruit PWM Servo Driver Library** (la misma de antes).
3. Placa **Arduino Uno**. El sketch ocupa el 95 % de la flash, así que no hay lugar para agregar mucho más.
4. La calibración medida el 4 de diciembre ya está en el código (`US0` y `US90`).

## 4. Primera prueba en el robot (en este orden)

Abrir el Monitor Serie del IDE: **115200 baudios, «Nueva línea»**.

1. Al arrancar debe decir `Joystick OK.` (o `Sin joystick…`) y luego `#LISTO`.
2. `info`: muestra L3, la velocidad y los puntos guardados.
3. `ir 130 0 130`: la punta va al frente, a 13 cm de altura. Luego `home`.
4. **Sentido del joystick.** Con el LED del plano horizontal encendido:
   - Empujar el joystick **hacia adelante** debe alejar la punta de la base.
   - Empujarlo **a la izquierda** debe moverla hacia la izquierda, vista desde atrás del robot.

   Si un eje va al revés, cambiar `SIGNO_JX` o `SIGNO_JY` a `-1` y volver a subir el sketch.
5. **Clic del joystick:** cambia al plano vertical (LED D9). Ahora adelante/atrás sube y baja la punta.
6. **GUARDAR** (corto) guarda el punto, y la web lo muestra si está conectada. Con **3 o 4 puntos** guardados, **REPRODUCIR** los recorre en bucle. Otro toque de REPRODUCIR frena suave y vuelve a home.
7. **PARO** detiene todo de golpe y mantiene la postura.
8. GUARDAR mantenido 1.5 s borra todos los puntos.
9. **Cerrar el Monitor Serie** antes de usar la web: solo un programa a la vez puede usar el puerto.

## 5. La estación web

- **Abrirla:** doble clic en `web/INICIAR.bat`. Necesita Python instalado; si no está, instalarlo de python.org marcando «Add to PATH». Se abre `http://localhost:8090` y la ventana negra debe quedar abierta. **Usar Chrome o Edge**: Firefox no tiene Web Serial. Abrir `index.html` con doble clic no sirve; hay que entrar por `INICIAR.bat`.
- **Conectar robot (USB):** se elige el puerto del Arduino. Al abrir el puerto, el Uno se reinicia y **el brazo salta a home**, así que conviene que ya esté cerca de home. Desde ese momento el gemelo 3D sigue al robot real.
- **Pestañas:**
  - **Programa:** lista de trazos y cursor 3D (se arrastran las flechas). El primer punto de cada trazo se alcanza **con el LED apagado** y el resto se dibuja con el LED encendido. Arriba aparece el veredicto: «Todo alcanzable y seguro» o la lista de puntos con problemas.
  - **Crear:** figuras (corazón, estrella, espiral…), dibujo a mano, logo SVG y recorrido del borde de una pieza STL.
  - **Simular:** velocidad, gráficas de ángulos y de torque, y tabla con el % del torque máximo del SG90 que usa cada junta.
  - **Robot:** ejecutar el programa, frenar suave, home y soltar servos. También pasa trazos a la consola (EEPROM) y al revés.
  - **Registro:** todo lo que dice el robot, y una línea para escribirle comandos.
- **Teclas:** `Espacio` simula y pausa, `Esc` = PARO, `Supr` borra el punto seleccionado, `Ctrl+Z` deshace.
- El programa se guarda solo en el navegador. «Guardar…» lo baja como `.json` y conviene llevar una copia a la presentación. **`web/programa_demo.json`** es el programa de la demo (corazón + borde de la pieza); se carga con «Abrir…».
- **El corazón ya no está en el firmware.** Para tenerlo sin PC: seleccionar el trazo en la web → pestaña Robot → «Guardar trazo en el robot». Después, el botón REPRODUCIR de la consola lo dibuja solo.

## 6. Guion sugerido para la presentación (5–7 min)

1. **El problema (30 s).** Los robots industriales se programan de dos formas:
   - Con el *teach pendant*, llevando el robot punto a punto.
   - Fuera de línea, en un simulador, para no parar la producción.

   Esta estación hace las dos cosas con un brazo de 4 servos.
2. **En línea (1–2 min).**
   - Con el joystick, llevar la punta a 3 o 4 puntos y guardarlos.
   - Mostrar el cambio de plano y los LED.
   - Reproducir en bucle y apretar **PARO** a mitad del recorrido para mostrar la seguridad.
   - En la web, «Pasar a un trazo» lleva esos puntos al gemelo 3D.
3. **Fuera de línea (2 min).**
   - En la pestaña Crear, dibujar algo a mano o agregar una estrella.
   - Arrastrar un punto fuera del alcance: el trazo se pone en rojo y la web explica por qué. Activar «Zona alcanzable».
   - En la pestaña Simular, mostrar ángulos y torques: el hombro usa ~22 % del SG90.
   - «Ejecutar en el robot»: el gemelo y el robot se mueven juntos.
4. **Del CAD a la trayectoria (1 min).**
   - Poner el marco impreso en su marca de la mesa: centro en **x = 145 mm** delante del eje de la base, y = 0, girado 90° (el lado largo cruzado frente al robot).
   - Crear → «Seguir el borde de una pieza» → ejecutar. El robot recorre el borde 10 mm por encima, como una boquilla de pegamento.
5. **Cierre con light painting.** Apagar la luz y sacar una foto de exposición larga del corazón o del logo.

**Marcar la mesa:** con cinta, marcar el eje de la base y una línea hacia +x (el frente). La pieza va centrada 145 mm hacia adelante. Para ubicarla, «Ir» a un punto del borde (por ejemplo `ir 117 0 45`) y acomodar la pieza bajo la punta.

**Light painting:**
- **Lugar:** cuarto oscuro, con el celular en un trípode o apoyado, **de frente al robot** (sobre el eje +x), a la altura de la figura (~13 cm) y a 1–1.5 m.
- **Android:** modo Pro / Manual, exposición de 15–30 s e ISO bajo (100–200).
- **iPhone:** Live Photo con el efecto «Exposición larga», o una app como NightCap.
- **Tiempos:** el corazón tarda ~19 s. Disparar justo antes de «Ejecutar». Sale bien legible porque el LED se apaga solo en los traslados entre trazos.
- **Probar antes del día.** Si la foto sale lavada, bajar ISO o tapar parte del LED con cinta.

## 7. Qué se verificó y qué falta probar en el robot

Todo lo de abajo se probó **sin el robot**: el firmware real compilado para la PC, con un Arduino simulado que reproduce el reloj, el buffer serie de 63 bytes y el tiempo de cálculo estimado del Uno.

| Verificado en simulación | Resultado |
|---|---|
| Seguir un círculo de 70 mm | Desvío máximo 0.23 mm, 0 bytes perdidos |
| Web ↔ firmware: programa completo (corazón + borde) | Ambos trazos OK, 34.6 s reales contra 33.9 s predichos por la web, desvío mediano 0.1 mm, 0 posturas inseguras |
| PARO desde la web o el botón | Se detiene en ~40 ms |
| Frenar suave | Frena en ~0.9 s y el programa no sigue con el trazo siguiente |
| Consola | Guardar puntos, cambiar de plano, reproducir en bucle, frenar y volver a home |
| Joystick | Llega a los bordes reales de la zona segura sin posturas inseguras; avisa `#LIMITE` en el borde |
| Punto fuera de alcance | Frena suave, explica qué punto falló y vuelve a home |
| Simulador de la web | Coincide con el firmware: máximo 0.32° de diferencia |
| Dinámica de la web | Coincide con el modelo de Python del informe |

**Falta comprobar en el robot real:**
- El **sentido del joystick** (`SIGNO_JX`, `SIGNO_JY`).
- El cableado de botones y LED.
- **L3** con el LED montado.
- Que el Uno real calcule a tiempo. Se simuló con costos estimados; si se atrasa, la punta va más lenta pero no se desvía. En ese caso, bajar `vel`.
- La conexión Web Serial con el Uno real (reinicio al conectar y `#LISTO`).

## 8. Problemas comunes

| Síntoma | Solución |
|---|---|
| «No se pudo conectar» | Cerrar el Monitor Serie del IDE (u otra pestaña con la web conectada) |
| La web dice «abre esta página en Chrome o Edge» | Usar Chrome o Edge y entrar con `INICIAR.bat` |
| `INICIAR.bat` dice «No se encontro Python» | Instalar Python 3.7+ de python.org marcando «Add python.exe to PATH» y volver a abrirlo |
| `INICIAR.bat` dice «El puerto 8090 esta ocupado» | La estación ya está abierta en otra ventana negra (usar esa) u otro programa usa el puerto: cerrarlo |
| El joystick no hace nada | Se tocó al encender: reiniciar el Arduino sin tocarlo. Revisar VRx en A2 y VRy en A3 |
| La punta se queda quieta y aparece «Borde de la zona segura» | Es el límite de seguridad (eslabones a ≥ 12 mm de la mesa y ±80° por junta). Mover hacia otro lado |
| Los servos zumban quietos | Es normal en el SG90. En home casi no hacen fuerza y la base queda sin pulso |
| El trazo sale en rojo en la web | Ese punto no se alcanza o pasa muy cerca de la base o de la mesa. Moverlo o achicar la figura |
| Cambié un archivo de la web y no se ve | Recargar la página (`servidor.py` desactiva la caché) |

## 9. Ajustes rápidos en el firmware

| Constante | Para qué |
|---|---|
| `L3_PUNTA` | Largo de la punta (LED) |
| `velMm` | Velocidad inicial de la punta (mm/s); también se cambia con `vel N` o desde la web |
| `V_JOG` | Velocidad del joystick (mm/s) |
| `SIGNO_JX`, `SIGNO_JY` | Invierten los ejes del joystick |
| `ZONA_TRABAJO` | Adónde va la punta al tocar el joystick estando en home |
