# Contexto del proyecto: brazo seguidor de trayectorias (SG90)

> **Para quien continúe (persona o Claude):** este documento resume todo lo hecho y decidido hasta ahora. Está en `doc/docs/` del repositorio.
>
> **Repositorio reordenado (8-dic-2026) para subirlo a GitHub, y otra vez el 16-dic-2026** (todos los STL, el CAD y los scripts de las piezas en `stl/`, que reemplaza a `hardware/`; documentación y `evidence/` dentro de `doc/`, carpeta `video/`). Las secciones de abajo conservan las rutas viejas; equivalencias:
>
> | Ruta vieja | Ruta nueva |
> |---|---|
> | `CONTEXTO.md`, `GUIA_ESTACION.md`, `GUIA_CABLEADO.html`, `MANUAL_USO_BRAZO.pdf` | `doc/docs/` |
> | `LEEME.md` (piezas) | `doc/docs/PIEZAS.md` |
> | `calibracion/LEEME_calibracion.md` y sus `.png` | `doc/docs/CALIBRACION.md` y `doc/docs/img/` |
> | `calibracion/BrazoSG90/` | `firmware/calibracion/BrazoSG90/` |
> | `calibracion/ParticulaLibre/`, `calibracion/PruebaSuave/` | `firmware/anteriores/` |
> | `calibracion/Brazo_SG90.FCStd` | `stl/cad/` |
> | `STL_imprimir/`, `STL_imprimir_v2/` | `stl/v1/`, `stl/v2/` |
> | `referencia/`, `scripts/` | `stl/referencia/`, `stl/scripts/` |
> | `informe_dinamica/codigo/` | `doc/evidence/` (primero se llamó `evidencia/`) |
> | `informe_dinamica/` (informe docx/pdf y figuras) | **ya no se incluye** (ver 8b) |
> | `js/kin.js`, `js/simulador.js`, `js/serie.js` | `web/js/nucleo/`, `web/js/robot/` |
> | `estacion_web/` (la aplicación web) | `web/` (el comentario de `firmware/EstacionBrazo/EstacionBrazo.ino` que la nombra no se cambió, para no tocar el firmware) |
>
> **Estado: proyecto finalizado (20-dic-2026).** Empieza por **0n**: qué quedó funcionando, qué se probó en el robot y las limitaciones conocidas.
>
> **Para profundizar:**
> 0. Si vas a tocar la **estación web**, lee **0k** (partícula libre en vivo, en Crear) y **0j**: interfaz nueva (4 pestañas, botón ▶/⏸, reanudar) y la estructura del código (`config.js`, `nucleo/`, `robot/`, `ui/`). Las rutas `js/kin.js`, `js/simulador.js`, `js/serie.js` que aparecen en las secciones de abajo ahora están en `js/nucleo/` y `js/robot/`.
> 1. Lee **0i**: el resumen del 8-dic (sus pendientes ya están cerrados, ver 0n).
> 2. Los detalles de cada arreglo, del más nuevo al más viejo, están en **0h** (vibración, memoria, ajuste en la web, pausa), **0g** (compensación del peso), **0f** (elección de phi) y **0e** (recalibración).
> 3. Para entender cómo se reparten el trabajo la web y el Arduino, lee **0d**. La estación de programación está en **0c** y en **`GUIA_ESTACION.md`**. El cableado está en **`GUIA_CABLEADO.html`** y los comandos en **`MANUAL_USO_BRAZO.pdf`** (no incluye `comp` ni `vib`, que están aquí).
> 4. Las secciones 0b, 0 y 1–9 son la historia del proyecto: diseño de las piezas, cinemática, calibración e informe de dinámica.

## 0n. Cierre del proyecto (20-dic-2026)

**El proyecto está finalizado.** Esta sección manda sobre cualquier «falta probar» o «pendiente» de las secciones de abajo, que se conservan como historia.

**Probado en el robot real** (confirmado por el usuario el 20-dic-2026):
- **Joystick:** funciona, con `SIGNO_JX = 1` y `SIGNO_JY = 1` (sin cambios en el firmware), incluido el modo Joystick de la web.
- **Estación web:** conexión por USB, ejecutar, frenar y reanudar.
- **Partícula libre** en vivo.
- **Recta** con `vib 1.5`.
- **L3** con el LED (89,1 mm, el valor del firmware).
- **Alimentación** de los servos.

No se registraron cifras de estas pruebas: si se necesita un valor de precisión de la recta, hay que medirlo y anotarlo aquí.

**Versión final:** firmware `firmware/EstacionBrazo/` y web `web/` (se abre con `INICIAR.bat`).

**Limitaciones conocidas** (no son tareas pendientes):
- Los SG90 no informan su posición: los ángulos que muestra la web son los que el firmware mandó, no una medición.
- Con SG90 es esperable un error de ±1–3 mm en la punta, por el juego de los engranajes.
- La flash del Uno está llena (32098 de 32256 bytes): para agregar algo al firmware hay que quitar otra cosa, por ejemplo `comp`.
- Si se desconecta el USB en medio de un movimiento, la web puede quedar «ocupada» hasta recargar la página.
- `MANUAL_USO_BRAZO.pdf` no incluye `vib` ni `comp` (están en 0g y 0h).

**Ideas de mejora, opcionales:** sensores de posición en las articulaciones, un MG90S en el codo o un contrapeso en el antebrazo.

## 0m. Diseño del panel derecho: tarjetas plegables y ayudas (i) (10-dic-2026)

Solo diseño (HTML y CSS, más `web/js/ui/tarjetas.js`); **ningún `id` cambió** y la lógica, el robot y el firmware no se tocaron. La barra superior, la vista 3D y la barra de «▶ Simular» quedan igual.
- **Ayudas en (i):** los textos explicativos fijos y los subtítulos grises de los títulos pasaron a un botón (i) junto al título de su sección (`<button class="info" data-ayuda="…">`), que abre una burbuja chica; se cierra con clic afuera o `Esc` (que sigue siendo PARO). Partícula y Joystick mantienen su modal con las instrucciones largas. Quedan a la vista solo los textos de estado (alcanzable, % de la zona, estado del joystick, avisos).
- **Tarjetas plegables:** cada sección es `<section class="tarjeta" data-t="id">` con cabecera y contenido. Clic en la cabecera la pliega; se recuerda en el navegador (`CONFIG.guardado.tarjetas`). Empiezan plegadas (`data-cerrada`): Dibujar a mano, SVG, Pieza, Consola física, L3 y Análisis. Plegadas muestran un resumen (consola: puntos; L3: mm; Análisis: duración y problemas). Al abrir Análisis se redibujan las gráficas (evento `tarjeta:abierta`).
- **Filas con un mismo patrón:** etiqueta a la izquierda con ancho fijo (`.f` / `.et`), campos x/y/z en tres columnas iguales con la letra adentro (`.c3`, `.campo`), deslizadores con el valor fijo a la derecha (`.desl`), un solo botón azul por tarjeta a la derecha (`.acc`).
- **Programa:** la caja grande de estado es una línea compacta; Deshacer / Programa nuevo / Abrir / Guardar son íconos en la cabecera de «Trazos». **Configuración:** «Sin robot / Conectado» es una línea con un punto de color. Las pestañas llevan ícono (el texto está en `<span class="tx">`, que es lo que cambian Partícula y Joystick).
- Verificado: las 4 pestañas en los 3 modos, ventana ancha y angosta, sin errores en consola; la prueba completa del modo Programa, la de Partícula con robot y la de Joystick dan lo mismo que antes; la simulación, idéntica.

## 0l. Modo Joystick en la web: solo escucha y graba el recorrido (10-dic-2026)

Tercer modo de la barra: **[Programa] [Partícula] [Joystick]**. Módulo independiente `web/js/ui/joystick-ui.js`. **El firmware no cambió**: el Arduino ya atiende el joystick cuando la web no le manda nada, e informa los ángulos (`@`, cada 100 ms mientras se mueve) y los eventos `#JOG`, `#PLANO`, `#LIMITE`, `#REPRO`.
- **La web solo escucha:** en este modo se apagan ▶, Home, Soltar, los botones de la consola física (Configuración) y la línea del Registro, porque cualquier texto que llegue al Arduino le quita el control al joystick. **PARO** (y `Esc`) siguen activos. Un ajuste de servos (vib/comp) cambiado en el modo no se manda: se manda al salir.
- **Al entrar al modo** (o al conectar estando en él, después de lo que la web manda al conectar) se manda una sola vez `consola 1` e `info`. Con `joy 0` avisa «El robot no detecta el joystick» y no deja grabar.
- **Estado en el panel:** detectado o no, plano horizontal/vertical, moviendo / quieto / borde de la zona segura / la consola está reproduciendo.
- **Grabar:** «● Grabar» / «■ Detener» (en el panel, porque ▶ está apagado). Cada ángulo que llega se pasa a posición de la punta con `kin.fk`; solo se suma un punto si la punta se movió ≥ 1 mm. Al detener se simplifica en 3D (Douglas-Peucker, 0,5 mm). Con `#REPRO` la grabación se pausa y sigue con `#FIN` (lo reproducido por la consola no se graba). Se detiene sola a los 3000 puntos, al desconectar o al salir del modo. Parámetros en `CONFIG.joystick`.
- **Vista 3D:** como en Partícula, no se ven los trazos del programa ni el cursor; lo grabado se dibuja en celeste. «▶ Simular» se oculta (sin robot no hay joystick). La pestaña Crear se llama «Joystick» y la pestaña Programa se oculta.
- **Último recorrido y guardados:** al pie del panel, fijo, el estado y «Guardar en Programa» (trazo *«Recorrido joystick hh:mm»*, `origen: "joystick"`); arriba, la lista «Recorridos guardados» con ✕ (también borra de Programa; Ctrl+Z lo recupera). Al ejecutarlo en Programa la punta pasa por los mismos puntos, a la velocidad de Configuración y con el LED encendido (no repite las pausas que se hicieron con el joystick). La posición sale de los ángulos que informa el Arduino: es lo que el robot cree que hace (el juego de engranajes no aparece).
- **Enganches genéricos nuevos (sin tocar la lógica de los otros modos):** `soloEscucha` y `alConectar()` en `registrarModo` (`ui/modos.js`, `ui/conexion.js`); `E.oyentes.angulos` / `E.oyentes.evento` para que un módulo escuche al robot. La lista de guardados y el modal de ayuda pasaron a `ui/recorridos.js`, que usan Partícula y Joystick.
- **Verificado** con un Arduino falso que simula la consola: al conectar en el modo manda `info, vib, comp, prog` y recién después `consola 1, info`; en el modo, Registro y ajuste no mandan nada; PARO manda `x`; grabar 25 puntos → 11 al simplificar; pausa con `#REPRO`; guardar; al salir se manda el ajuste pendiente; con `joy 0` el aviso. El modo Programa (prueba completa) y la partícula con robot dan lo mismo que antes; la simulación, idéntica. **Probado también con el joystick real: funciona (ver 0n).**

## 0k. Partícula libre en la web, en vivo (8-dic-2026, noche)

`EstacionBrazo` no tiene el modo `libre` de `firmware/anteriores/ParticulaLibre` (la flash del Uno está llena). Por eso la partícula libre se agregó **en la web**, como **módulo independiente**. El firmware no cambió.

- **Modos en la barra superior** (selector con íconos, `js/ui/modos.js`): **Programa** (trazos, el de siempre) y **Partícula libre**.
  - **En modo Partícula** se oculta la pestaña **Programa**, la pestaña Crear pasa a llamarse **«Partícula»**, y la vista 3D **no muestra los trazos del programa, el cursor ni la postura fantasma**: solo la zona y la estela del recorrido actual. Así no se confunde lo que se inventa (partícula) con lo que se repite (programa). Al volver a modo Programa todo reaparece.
  - **La barra de arriba es para el robot físico:** sin robot, ▶, Home y Soltar quedan apagados en todos los modos. El **▶ actúa según el modo**: en Programa ejecuta el programa; en Partícula libre inicia la partícula en vivo. **⏸** frena, **■** es PARO, igual en los dos modos.
  - **Sin robot se usa «▶ Simular» (abajo)**, que reproduce la simulación **del modo activo**: el programa, o en Partícula una partícula simulada en vivo (ver más abajo). La barra de tiempo, ×1/×2/×4 y la estela son las mismas. Lo hace `ui/simulacion.js` (`simActiva()`): un modo puede registrar su propia `simulacion()`; si no, se usa la del programa.
  - El selector se bloquea mientras el robot trabaja.
  - **La pestaña Crear cambia con el modo:** en Programa muestra las herramientas de trazos (plano, figuras, dibujo, SVG, pieza); en Partícula libre, solo los ajustes de la partícula (duración en s, 0 = hasta frenarla; «Posición (centro, mm)» y «Tamaño (mm)»; «Mostrar zona en 3D»; «Recorridos guardados»; al pie, fijo, el estado del último recorrido y «Guardar en Programa»; las instrucciones están en el ícono «i» junto al título, que abre un modal). Al elegir Partícula se abre Crear. El elipsoide de la zona solo se ve en ese modo; el plano amarillo, solo en Programa. Lo hace el CSS con `<body data-modo="…">`.
  - Los modos se **registran solos**: Programa en `ui/ejecucion.js`, Partícula en `ui/particula-ui.js` (nombre, ícono, acción del ▶ y, si tiene, su `simulacion()` para «▶ Simular»). El panel ya **no** tiene botones Iniciar/Detener.
- **Zona (el «huevo»):** se edita con los números o **arrastrándola en la vista 3D** con sus propias flechas (no las del cursor de Programa): «Mover» cambia el centro y «Tamaño» las medidas. **En el panel el tamaño se escribe como medida total por eje** (de punta a punta, de 20 a 300 mm; por dentro se usa el semieje, de 10 a 150 mm en `CONFIG.particula`, que es lo que se guarda en el navegador). Un valor fuera de rango se ajusta al límite con un aviso; las flechitas de los campos van de a 5 mm. «Zona por defecto» vuelve a la de `config.js` (80 × 140 × 90 mm). Las flechas se ocultan mientras simula o el robot trabaja (la zona vale para el próximo recorrido).
  - **Alcance:** se prueban 300 puntos fijos repartidos en la zona y se muestra «Zona: N % alcanzable»; el huevo queda violeta (≥ 70 %), amarillo (40–70 %: la partícula solo usa la parte alcanzable) o rojo (< 40 % o centro inalcanzable: se va a trabar seguido). La partícula nunca va a un punto imposible: cada punto se valida igual que antes.
  - La zona y la duración se **guardan en el navegador** (`estacion.particula`).
- **En vivo:** la web genera **cada punto en el momento en que el Arduino lo pide** (`#N 2` durante `tray`). La lógica es la de ParticulaLibre:
  - la punta se mueve dentro de un elipsoide (centro 115, 0, 120 y semiejes 40 × 70 × 45 mm, en `CONFIG.particula`);
  - avanza casi derecho, con un giro al azar; si no puede, prueba otra dirección hacia el centro, y si se atasca da media vuelta;
  - el paso es de 8 a 16 mm, según la velocidad de Configuración.
- **Validación:** cada punto se comprueba antes de mandarlo. Tiene que estar dentro de la zona y el brazo tiene que poder seguir la recta en tramos de 8 mm sin saltar más de 15° en ningún servo, con la inclinación buscada en ±45°, como el firmware.
- **Inicio:** si la punta está fuera de la zona (por ejemplo en home), primero va al centro con `ir`, sin dibujar.
- **Cómo se detiene:**

  | Acción | Qué pasa |
  |---|---|
  | Duración cumplida | Manda `fin` y el robot recorre lo que tiene en cola (~3 s) |
  | ⏸ de la barra | Frena suave (`alto`) |
  | PARO | Para al instante (`x`) |

  No deja nada para «reanudar».
- **Sin robot (simulación), en vivo igual que con el robot:** no hay recorrido hecho de antemano. Mientras «▶ Simular» avanza, la web inventa los puntos que hacen falta (unos 2 s por delante, como la cola del Arduino) y los pasa por el **simulador del firmware** (sale de home, va al centro de la zona, deambula y vuelve a home).
  - La barra de tiempo **solo muestra el avance** (no se puede adelantar); cada «▶ Simular» desde el principio es un **recorrido nuevo**; pausa y ▶ siguen el mismo.
  - **Duración** como en vivo: al cumplirse deja de inventar puntos, recorre los que ya tenía (~2–3 s más) y vuelve a home. Con 0 sigue hasta pausarla.
  - Al agregar puntos solo cambian los últimos ~1,5 s del trazo simulado, así que lo ya mostrado no cambia (verificado: 0 posturas mostradas cambiaron en 4 corridas).
  - También queda como «Último recorrido» (lo recorrido hasta ese momento). Lo hace `simVivo` (registrado por `ui/particula-ui.js`, usado por `ui/simulacion.js`).
- **Último recorrido (sin grabación automática, desde el 10-dic):** lo último que hizo la partícula, sea simulación o robot, queda **en memoria** como «Último recorrido». Su estado y el botón «Guardar en Programa» están en un **pie fijo al fondo del panel** (siempre a la vista; la lista de arriba se desplaza). **No se guarda solo**: «Guardar en Programa» lo pasa a Programa como trazo *«Recorrido partícula hh:mm (simulación|robot)»*, y en modo Programa ▶ lo repite exacto. Al empezar otro recorrido se reemplaza; si no se había guardado, avisa «El recorrido anterior no se guardó». Con el robot, ⏸ y PARO lo recortan donde quedó el brazo y reanudar suma al mismo. El trazo guardado lleva la marca `origen: "particula"`.
- **Recorridos guardados (10-dic):** al pie del panel, lista **solo para ver** (nombre, puntos, largo; el más nuevo arriba) de los trazos de Programa que salieron de la partícula: los que tienen la marca `origen`, o por el nombre «Recorrido partícula…» los guardados antes. Sin editar ni mostrar en 3D; se ejecutan y editan en modo Programa. El botón ✕ de cada uno lo **elimina también de Programa** (Ctrl+Z lo recupera, como al borrar en Programa). Sigue a Programa (guardar, renombrar, borrar, abrir) revisándolo cada 0,5 s, sin tocar `programa.js`. (Antes había una casilla «Guardar el recorrido en Programa» que grababa sola: se quitó porque el trazo guardado se veía encima del recorrido nuevo y confundía.)
- **Reanudar (desde el ▶ de la barra):**
  - al frenar (⏸, Detener o PARO), el robot descarta lo que tenía en cola; la web **recorta** el trazo hasta el punto exacto donde quedó el brazo (tramo más cercano a la última posición `@`, como el reanudar de programas);
  - el ▶ muestra el punto amarillo; su aviso dice «Se frenó la partícula libre… Reanudar / Empezar partícula libre de cero / Cancelar». **Reanudar** sigue con lo que se frenó y **cambia al modo** que corresponde (por ejemplo, si estás en Programa y se frenó la partícula, vuelve al modo Partícula y sigue); **empezar de cero** arranca el **modo activo** desde el principio (en modo Programa el botón sigue diciendo «Desde el inicio»);
  - **Reanudar** sigue deambulando desde donde está el brazo, con la misma dirección y el tiempo que faltaba, y **agrega al mismo trazo**. Si el brazo se movió más de 8 mm (joystick, `ir`), primero vuelve con `ir` a donde frenó, sin dibujar;
  - si el trazo grabado se borró o editó, reanuda en un trazo nuevo;
  - **lo borran:** Home, Soltar, desconectar, duración cumplida, o elegir «Empezar de cero».
  - **Enganche genérico** (`ui/ejecucion.js`): un `E.reanudar` puede traer `texto()`, `dialogo()` y `seguir()` propios. El de programas no cambió; el ▶, el punto amarillo y las reglas que lo borran sirven para los dos.
- **Archivos:** `js/nucleo/particula.js` (generador), `js/robot/tray-vivo.js` (tray con puntos generados a pedido; usa el enganche `robot.trayActiva` de `serie.js` sin modificarlo) y `js/ui/particula-ui.js` (panel, grabación y reanudar).
  - Agregados en lo existente: el bloque en `index.html` (Crear), `CONFIG.particula` en `config.js`, 2 líneas en `app.js`, el enganche genérico de reanudar (unas líneas en `ui/ejecucion.js` y `ui/simulacion.js`) y el registro de modos (`ui/modos.js`, `E.modo`/`E.modos` en `ui/estado.js`, unas líneas en `ui/conexion.js`, el CSS del selector y de Crear, y una condición en `ui/crear-ui.js` para no mostrar el plano amarillo en modo Partícula).
  - **Para quitarla:** borrar esos 3 archivos y esos agregados.
- **Verificado:**
  - Generador: 27 000 puntos (a 10, 30 y 40 mm/s), todos dentro de la zona, sin atascos. El simulador del firmware los recorre **sin problemas**. Tarda ~0,02 ms por punto.
  - Con un Arduino de mentira: los puntos salen solo cuando el robot los pide, y funcionan la duración, ⏸, PARO y el bloqueo de ▶ mientras corre.
  - Grabación y reanudar (Arduino de mentira): el trazo recortado termina a menos de 0,25 mm de donde quedó la punta; reanudar sigue en el mismo trazo sin `ir`, o con `ir` si el brazo se movió; ▶ repite el trazo con exactamente los mismos puntos; Deshacer borra la grabación; Home descarta lo frenado.
  - Modos (Arduino de mentira): selector y Crear cambian con el modo; sin robot la barra de arriba queda apagada en los dos modos y «▶ Simular» simula la partícula en vivo (sin adelantar, recorrido nuevo en cada inicio, duración como con el robot, se guarda como trazo); al conectar se enciende y la partícula en vivo, ⏸, reanudar y PARO siguen igual; cambiar de modo con robot no mueve el gemelo; selector bloqueado mientras corre; reanudar la partícula desde el modo Programa vuelve al modo Partícula; «Empezar partícula libre de cero» crea un trazo nuevo; ⏸ mientras va al centro de la zona frena sin error.
  - Lo existente no cambió: la simulación es idéntica y se mandan los mismos comandos.
  - **Probado también en el robot real (ver 0n).**

## 0j. Estación web: interfaz nueva y arquitectura del código (8-dic-2026, noche)

Trabajo hecho con Claude solo sobre `web/`. **El firmware no se tocó** y la web le manda al Arduino exactamente los mismos comandos que antes.

### 0j.1 Interfaz (decidida con el usuario)
- **4 pestañas:** Programa, Crear, **Configuración** y Registro.
  - Configuración junta lo que estaba en las pestañas Simular y Robot: velocidad de la punta, pausa en cada punto, vibración y compensación, consola física (EEPROM), L3 y, al final, el análisis de la simulación (gráficas de ángulos y torque).
  - La velocidad está **solo** en Configuración, no en la barra.
- **Barra superior, minimalista** (íconos de línea, sin fondo):
  - **un solo botón ▶/⏸**: ▶ ejecuta; mientras el robot trabaja pasa a ⏸ (amarillo) y frena suave; si hay algo frenado, ▶ lleva un punto amarillo y ofrece reanudar;
  - **PARO** al lado (cuadrado rojo, tecla `Esc`), siempre activo;
  - Home y Soltar, separados por una línea;
  - el progreso es una línea fina al pie de la barra, con el texto al lado.
- **Reanudar:** Frenar suave o PARO cancelan el programa y el brazo queda quieto. La web anota por dónde iba: busca el tramo más cercano a la última posición `@`, sin pasar de los puntos ya enviados. Al pulsar ▶ aparece «Reanudar / Desde el inicio / Cancelar».
  - Reanudar sigue con `tray` desde donde está el brazo, sin `ir`.
  - Si el brazo quedó a más de 8 mm del tramo, primero va con `ir` al último punto dibujado.
  - **Home, Soltar** (o escribir `home` o `soltar` en el Registro), editar el programa o desconectar **borran** lo frenado, y ▶ empieza de cero.
  - Si el programa se cortó por un punto inalcanzable, no se ofrece reanudar.
- **Primera entrada:** la web arranca con el programa **vacío** (antes cargaba un corazón de ejemplo). Si hay un programa guardado en el navegador, se abre ese; el corazón sigue disponible en Crear › Figura, y la demo en «Abrir…» › `programa_demo.json`.
- Detalle conocido, sin cambiar: al desconectar, el texto «Frenado en…» puede quedar visible en la barra hasta la próxima acción (ya pasaba así).

### 0j.2 Estructura del código (`web/js/`)
```
config.js      CONFIGURACION GENERAL (un solo lugar): velocidad, pausa, vib/comp, L3, puerto serie,
               reanudar, nombres y colores de las juntas, claves de guardado
app.js         arranque: crea la escena y el robot, llama a iniciar…() de cada modulo, teclado
nucleo/        logica sin pantalla
  kin.js         cinematica: copia de firmware/EstacionBrazo/kin.h
  simulador.js   simula EstacionBrazo.ino cuadro a cuadro
  dinamica.js    torques: copia de doc/evidence/parametros_robot.py
  crear.js       figuras, SVG, borde de pieza
robot/
  serie.js       Web Serial y protocolo del Arduino
ui/            pantalla (antes todo estaba en app.js, ~870 lineas)
  estado.js      estado compartido en un objeto E (programa, seleccion, simulacion, robot, reanudar, ajuste)
  util.js        $, aviso, log, formatos
  programa.js    pestaña Programa       crear-ui.js    pestaña Crear y zona alcanzable
  simulacion.js  validar, reproducir, graficas
  configuracion.js  pestaña Configuración   registro.js   pestaña Registro
  conexion.js    conectar, botones segun haya robot, eventos #, tarea()
  ejecucion.js   ▶/⏸, PARO, Home, Soltar, reanudar    pestanas.js   cambio de pestaña
  robot3d.js     escena 3D               graficas.js    graficas en canvas
```
- **Capas:** `nucleo/` no toca la pantalla, `ui/` usa `nucleo/` y `robot/`, y todos pueden leer `config.js`.
- **Regla para las variables:** si la usa más de un archivo o alguien querría ajustarla, va en `config.js`. Si es propia de un archivo, va al principio de ese archivo, en un bloque `// ===== PARAMETROS DE ESTE ARCHIVO =====`. Por ejemplo: medidas del brazo en `kin.js`, constantes del firmware en `simulador.js`, masas en `dinamica.js`, colores en `robot3d.js` y `graficas.js`, escala del lienzo en `crear-ui.js`.
- Los valores marcados «= firmware» en `config.js` y los bloques de `kin.js` y `simulador.js` deben coincidir con `EstacionBrazo.ino` y `kin.h`. Si se cambian allá, hay que cambiarlos aquí.
- Los deslizadores de Configuración toman su rango y su valor inicial de `config.js`; `index.html` ya no tiene esos números.
- Cada módulo de `ui/` solo declara funciones y exporta un `iniciar…()` que conecta sus botones. `app.js` los llama en orden. El estado compartido está siempre en `E` (por ejemplo `E.prog`, `E.ocupado`, `E.reanudar`).
- Se actualizaron las rutas de `firmware/pruebas_pc/web_vs_firmware.mjs` y su `LEEME.md`. El comentario de `EstacionBrazo.ino` que dice «Igual en js/simulador.js» se refiere ahora a `js/nucleo/simulador.js`; no se tocó para no modificar el firmware.

### 0j.3 Cómo se verificó la reorganización
- Simulación (Node, antes y después): el programa de la demo y 3 rectas a 30 y 15 mm/s dan **idénticos** cuadros, duración, problemas y sumas de ángulos y torques.
- Web con un Arduino de mentira en el navegador (mismo protocolo), antes y después: conectar, ejecutar, frenar, reanudar, PARO, Home, `home` en el Registro, pausa en cada punto, vib/comp, consola física, Registro, velocidad y desconectar. Se mandaron los mismos comandos; solo cambian las cantidades que dependen del momento exacto del frenado.
- Sin robot: figuras, borde de pieza, dibujo a mano, deshacer, Supr, cursor, nuevo trazo, simular y Espacio, zona alcanzable, L3 y gráficas. Mismos resultados que la versión anterior.
- **Probado también en el robot real (ver 0n).**

## 0i. Resumen del 8 de diciembre de 2026 y estado actual

**Problema del día:** en el robot real, las rectas no salían rectas. Primero «retrocedía y volvía»; después avanzaba en zigzag, trabándose y saltando. Mientras tanto, el gemelo 3D iba recto.

**Qué se hizo, en orden:**

| # | Qué | Dónde | Sección |
|---|---|---|---|
| 1 | Nueva calibración: US0 = {1520, 1500, 1450, 1600} y US90 = {2475, 2500, 2450, 2500}. El hombro cambió de sentido. | firmware | 0e |
| 2 | Elección de phi en `tray`: la postura que menos mueve las juntas, en vez de la «más centrada», para que las juntas no vayan y vengan. | firmware + `simulador.js` | 0f |
| 3 | Compensación del peso `comp N`, con el modelo del informe de dinámica. Se probó y **no arregla** el zigzag. | firmware | 0g |
| 4 | **Diagnóstico:** el SG90 del codo, con carga, no responde a pasos chicos (*stick-slip*): hace «pipipi», acumula ~6° y salta. Si se lo ayuda con la mano, sube. | pruebas | 0h |
| 5 | Vibración (dither) `vib N`: ±N° a 25 Hz mientras se mueve, y postura exacta al quedar quieto. **Mejoró claramente.** | firmware | 0h |
| 6 | `ir` reiniciaba el Arduino por falta de RAM. Se bajó `NB` de 16 a 12 y quedan 654 B libres. | firmware + `simulador.js` | 0h |
| 7 | Valores elegidos: **`vib 1.5`, `comp 0`**. El firmware arranca así. Hay un panel **Ajuste de los servos** en la pestaña Robot que los guarda y los manda al conectar. | firmware + web | 0h |
| 8 | **Pausa en cada punto** (0–3 s): el robot frena en cada punto del trazo, espera y sigue en recta. | web | 0h |
| 9 | `INICIAR_SIN_PYTHON.bat` + `servidor.ps1`: abrían la web sin Python, con el PowerShell de Windows. **Se quitaron al ordenar el repositorio** (a pedido del usuario); la web se abre con `INICIAR.bat`. | `web/` | — |

**Estado del firmware** (`firmware/EstacionBrazo/EstacionBrazo.ino`):
- Usa 32098 / 32256 B de flash y 1394 B de RAM (654 libres).
- **La flash está llena:** para agregar algo hay que sacar otra cosa (candidato: `comp`, que quedó en 0) o acortar textos.
- Los mensajes que lee la web (`#…`, `@…` y la línea «En marcha») no deben cambiar.
- Necesita la librería «Adafruit PWM Servo Driver Library» (se probó con la 3.0.3).

**Cómo quemar:** cerrar la pestaña de la web (el navegador se queda con el puerto) → Upload en el IDE → Ctrl+F5 en la web → Conectar. Si sale «programmer is not responding»: revisar el puerto, desenchufar y enchufar el USB, desconectar el cargador del PCA mientras se carga, o reset a mano al empezar la carga.

**Comandos nuevos** (Registro): `vib N` (0–3, arranca en 1.5) y `comp N` (0–60, arranca en 0). Ninguno se guarda en la EEPROM; la web los manda al conectar.

**Último video** (recta con `vib 1.5`, cámara en la mano y de costado): ya no se ven los tirones grandes, y la punta avanza continua entre cuadros (~0.17 s). La pinza cambia de inclinación gradualmente. **Que la línea sea recta no se pudo medir** con ese video, porque la cámara se movía y no había referencia.

**Pendiente en ese momento (cerrado, ver 0n):**
1. **Medir la recta** con la cámara apoyada (fija), de frente al plano de la línea, con una regla u hoja con una línea detrás, o con light painting del LED. Con SG90 es esperable un error de ±1–3 mm (juego de 0.5–1° a ~15 cm). Si se desvía 5 mm o más, revisar la calibración o probar `comp 5–20` junto con `vib 1.5`.
2. **Alimentación:** el cargador Xiaomi de 5 V / 2 A está unido con un cable USB pelado y cinta. Hay que pasarlo firme y soldado a la bornera verde del PCA, o usar una fuente de 5 V / 3 A o más.
3. Opcionales, si el codo sigue justo de fuerza:
   - Una liga o resorte de contrapeso en el antebrazo, que hace lo mismo que ayudarlo con la mano.
   - Un **MG90S** en el codo.
4. Estela del 3D: a veces se ve un salto hacia atrás en la estela cian. Se dejó de lado a pedido del usuario.
5. Actualizar `MANUAL_USO_BRAZO.pdf` y `GUIA_ESTACION.md` con `vib`, `comp`, el panel de ajuste y la pausa.

## 0h. Diagnóstico confirmado y vibración `vib N` (8-dic-2026)

**Pruebas en el robot** (codo con carga, en `q 1.5 3.3 58 58.7`):
- Ni con `comp 60` se mueve un paso de 3°.
- `comp 60` sí lo levanta (unos 10°), y un paso de 13° llega.
- En los pasos chicos el servo hace «pipipi»: lo intenta pero no puede.
- Si se lo ayuda con la mano, sube. Hacia abajo, a favor del peso, se mueve bien.
- **Conclusión:** el SG90 del codo no tiene fuerza para errores chicos contra el peso. Es *stick-slip*: se queda atrás, acumula unos 6° y salta. Eso es el zigzag del video. `comp` no lo arregla, porque corre el equilibrio pero no quita el rozamiento; dejarla en 0.

**Cambio en `EstacionBrazo.ino`.**
- `vib N` (0–3°, 0 = apagada; ahora arranca en 1.5, ver más abajo): mientras se mueve, `aplicar()` suma ±N° alternando en cada cuadro de 20 ms (25 Hz) a hombro, codo y muñeca. El codo va en contrafase para que la punta casi no vibre.
- `quieto()` vuelve a la postura exacta sin vibración y suelta la base. Se llama después de cada comando, del joystick y de `repro`.
- No se guarda en la EEPROM.

**Memoria** (primer intento; el estado final está en 0i). Con la librería real, la flash quedó en 32122 / 32256 B (sobran 134 B) y la RAM en 510 B libres. Para que cupiera se acortaron mensajes de texto, pero no los que lee la web: `En marcha` sigue siendo el comienzo de la línea. **Ya no queda lugar para más funciones** sin quitar otra cosa; por ejemplo `comp`, si no sirve.

**Reinicio con `ir` (arreglado).**
- Con 510 B de RAM libres, `ir` reiniciaba el Arduino: aparecía otra vez `#LISTO`. Es el comando que más pila usa (`ikCentrado` + `irPostura` + `moverSuave` + `aplicar`). Por eso la web se quedaba en «yendo al inicio».
- Se bajó `NB` (nodos por adelantado) de 16 a 12, también en `simulador.js`. A 30 mm/s sigue alcanzando para unos 2.9 s de anticipación.
- Quedó en 1394 B de RAM usada (654 libres) y 32094 B de flash.

**Valores elegidos en el robot:** `vib 1.5`, `comp 0`. Con `vib 1` la recta ya mejoraba.
- El firmware arranca con `vibA = 1.5`.
- En la web, pestaña **Robot**, hay una sección **Ajuste de los servos** con dos deslizadores (vibración de 0 a 3 en pasos de 0.5, compensación de 0 a 60 en pasos de 5) y un botón «Valores probados».
- Los valores se guardan en el navegador (`localStorage['estacion.ajuste']`) y se mandan al robot al conectar y al cambiarlos. Mientras ejecuta no se mandan, porque cualquier texto frena el robot.
- Si se escribe `vib N` o `comp N` en el Registro, los deslizadores se actualizan solos.

**Pausa en cada punto** (solo en la web, porque el firmware no tiene lugar):
- En la pestaña Robot hay un deslizador **«Pausa en cada punto»** de 0 a 3 s, en pasos de 0.25.
- Con 0 la recorrida es continua, como antes.
- Con una pausa, la web manda un `tray` por cada tramo (`tray`, `p x y z`, `fin`). El robot frena del todo en el punto; `quieto()` saca la vibración y deja la postura exacta. La web espera la pausa y manda el tramo siguiente, que sale en recta.
- **Paro** o **Frenar** durante la espera cortan el programa: el robot está quieto y no se enteraría, así que lo corta la web con `detenerPrograma`.
- En trazos con muchos puntos (por ejemplo el corazón, de 73) se detiene en todos.
- La simulación no cuenta las pausas en el tiempo total.

**Arreglos de hardware recomendados**, de más a menos efectivo:
1. Una liga o resorte de contrapeso en el antebrazo.
2. Alimentación firme, directa a la bornera.
3. Un MG90S en el codo.

## 0g. Robot real «se traba y salta»: compensación de gravedad `comp N` (8-dic-2026)

**Síntoma.** El gemelo 3D sigue la recta, pero el brazo real avanza a tirones. El codo, con carga, necesita unos 6° acumulados antes de moverse; sin carga avanza en pasos de 3°. Los servos no tienen realimentación, así que la telemetría `@` muestra lo que se ordena, no la posición real.

**Causa probable.**
- El SG90 es un control proporcional: para sostener el peso necesita un error, y cede hacia donde tira el peso.
- Se suman la zona muerta y el juego de los engranajes.
- La alimentación es débil: cargador Xiaomi de 5 V y 2 A, unido con un cable USB pelado y cinta. **En ese momento faltaba arreglarla; cerrado, ver 0n** (cables directos a la bornera verde y soldados, o una fuente de 5 V y 3 A o más).

**Cambio en `EstacionBrazo.ino`, en `aplicar()`.**
- Con el modelo del informe de dinámica (`parametros_robot.py`) se calcula el torque de gravedad de cada articulación, en g·mm:
  - muñeca = 488.5·sin(q1+q2+q3)
  - codo = 1354.8·sin(q1+q2) + muñeca
  - hombro = 2517.5·sin(q1) + codo
- Al pulso de cada servo se le suma `−compK · τ[kg·cm]` grados, con un límite de ±10°.
- `q`, la telemetría y el simulador no cambian, porque solo cambia el pulso.
- Valores típicos de τ sobre la recta: hombro 0.15–0.23, codo 0.12–0.16 y muñeca unos 0.04 kg·cm. El stall del SG90 es 1.8 kg·cm.
- Por ejemplo, con `comp 20` el codo recibe unos 3° de más.

**Comando `comp N`** (desde el Registro). N son grados por kg·cm, de 0 a 60; 0 la apaga y es el valor al encender. Se aplica al instante, sin moverse a otra postura, y no se guarda en la EEPROM.

**Compilado** con la librería real: 29780 B de flash (92 %) y 542 B de RAM libres.

**Ajuste pendiente en ese momento (cerrado: quedó `comp 0`, ver 0h).** Había que probar `comp 0`, `10`, `20` y `30` con los escalones del codo y con la recta desde la web, y quedarse con el valor que menos se trabe. Si el signo resultara al revés (cede más), avisar: habría que invertir la corrección por articulación.

## 0f. Recta que «retrocede y vuelve»: nueva elección de phi en `tray` (8-dic-2026)

**Síntoma en el robot:** con `tray`, la punta se aparta de la recta, vuelve y repite varias veces. En la recta (130,0,84.6)→(130,0,194.8) se ve contra una regla.

**Causa:** en cada paso de 8 mm, `trabajarGenerador()` buscaba phi en saltos de 3° y elegía la postura **más centrada** (`costo + 0.5·salto`). Ese criterio cambia de opinión de un paso al siguiente. La punta quedaba en la recta (simulado: x entre 129.95 y 130.18), pero hombro, codo y muñeca **cambiaban de sentido 8, 8 y 9 veces**. En cada cambio de sentido, el juego de engranajes del SG90 (1–2°) atrasa la punta 2–4 mm. El simulador no lo mostraba porque supone servos sin juego.

**Cambio (en `EstacionBrazo.ino` y en `js/simulador.js`, iguales):**
- Se elige la postura que **menos mueve las juntas** (`salto`). Si algún servo pasa de 70° (`COSTO_LIM`), suma una penalización de 100.
- phi se busca en pasos de **1°** (±3°) alrededor de la **predicción** `phi + último cambio` (limitada a ±3°/paso). Son 7 cálculos por paso, igual que antes.
- Si no hay nada cerca, o solo posturas de más de 70°, se busca en ±45° en pasos de 3°. La opción cercana válida queda de respaldo.
- Se quitaron `primero` y `COSTO_OK`.

**Resultado en el simulador** (23 trazos: demo, figuras en los dos planos, rectas). Cambios de sentido de más de 0.5°, sumando todas las juntas:
- Total: **1026 → 660**.
- Recta del síntoma: 24 → 2. Otra vertical: 33 → 2. Corazón de la demo: 105 → 50.
- `circulo_v` y `espiral_v`, que antes cortaban con «No alcanza el punto», ahora se completan.
- Empeoran un poco `infinito_h` (29 → 44) y la recta horizontal (2 → 4).
- Error de la punta respecto al trazo: igual o menor en todos. Duración: igual o menor, salvo los dos trazos que ahora se completan.

**Compilado:** 29.1 KB sin la librería Adafruit; ~31.3 KB (97 %) con ella. RAM libre: 550 B.

**Falta:** quemarlo y repetir la recta contra la regla.

## 0e. Recalibración del 8 de diciembre de 2026

Se recalibró el robot con `calibracion/BrazoSG90/BrazoSG90.ino` y se pasó la tabla a `firmware/EstacionBrazo/EstacionBrazo.ino` (líneas 43–48). **El firmware final no lee la EEPROM: la calibración va escrita en el código.**

| Junta | us0 (4-dic → 8-dic) | us90 (4-dic → 8-dic) | µs/grado nuevo |
|---|---|---|---|
| base | 1520 → 1520 | 2475 → 2475 | 10.61 |
| hombro | 1580 → **1500** | 550 → **2500** | 11.11 |
| codo | 1400 → **1450** | 2400 → **2450** | 11.11 |
| muñeca | 1480 → **1600** | 2430 → **2500** | 10.00 |

- **El hombro cambió de sentido:** antes +90° era 550 µs y ahora es 2500 µs. En la primera prueba hay que confirmar que `ir 130 0 130` dobla el hombro **hacia el frente**.
- Hombro y muñeca dan us90 = 2500, que es justo `US_MAX`. Con QMAX = 80° el firmware pide como máximo ~2390 µs (hombro) y 2400 µs (muñeca), así que no se recorta.
- EEPROM: la calibración quedó en los bytes 0–17 con firma `0xCA1B`. El firmware final busca la marca `0xA7` en el byte 0, así que el programa guardado arranca vacío. Es normal.
- Compilado para el Uno con arduino-cli (sin la librería Adafruit real): 28.7 KB sin la librería; con ella, ~30.9 KB.

## 0d. Actualización del 8 de diciembre de 2026: análisis del flujo web → Arduino y primera prueba de una recta

Revisión del código hecha con Claude (sin cambios en el código: firmware, web y servidor siguen iguales a la versión del 6-dic).

### 0d.1 Quién hace qué
- **`servidor.py` no habla con el Arduino.** Es un servidor de archivos estáticos (sin caché) en `127.0.0.1:8090`; solo entrega HTML, JS y STL al navegador.
- **El navegador habla directo con el Arduino** por Web Serial (USB, 115200 baudios), desde `js/serie.js`. Por eso hace falta Chrome o Edge.
- **La cinemática inversa que mueve el robot la calcula el Arduino** (`firmware/EstacionBrazo/kin.h`). La web tiene una copia exacta en `js/kin.js`, pero solo para simular, validar alcance y seguridad, y calcular torques.
- **La web manda coordenadas X Y Z en mm, nunca ángulos.** El único comando con ángulos es `q`, y la web no lo usa.
- `kin::ikSeguir()` en `kin.h` **no se usa**: quedó de ParticulaLibre; la reemplazó `trabajarGenerador()`.

### 0d.2 Comandos que manda la web (texto, uno por línea; el Arduino responde `#OK` / `#ERR`)
| Comando | Cuándo lo manda la web |
|---|---|
| `info` | Al conectar (respuesta `#INFO L3 … vel … prog … joy … plano … suelto …`) |
| `prog` | Al conectar y con «Leer consola» |
| `vel N` | Antes de ejecutar el programa |
| `ir x y z` | Para ir al **primer punto** de cada trazo (LED apagado) |
| `tray` → `p x y z` … → `fin` | Para **dibujar** el resto del trazo (LED encendido). El Arduino pide de a 2 puntos con `#N 2` |
| `home` | Botón Home y al terminar el programa |
| `x` | PARO (botón o `Esc`) |
| `alto` | Frenar suave (en realidad cualquier texto que no sea `x` frena durante un movimiento) |
| `soltar`, `borrar`, `agregar x y z`, `repro` | Botones de la pestaña Robot |

Además, la línea de la pestaña Registro envía cualquier texto tal cual. El firmware acepta también `q`, `pos`, `consola 0/1`, `repro N`, `tray 1` y `ayuda`, que los botones no usan.

**Ojo al leer el Registro:** la web **no muestra los comandos que mandan los botones**, solo las respuestas del Arduino. Solo lo escrito a mano aparece con `>`. Para saber qué se mandó hay que deducirlo de las respuestas.

### 0d.3 Cómo interpreta el firmware los dos comandos de movimiento
- **`ir x y z`, para reposicionar:**
  - Calcula la cinemática inversa **una sola vez**, para el destino. Usa `ikCentrado()`: prueba phi de −180° a 180° en pasos de 3° y elige la postura más alejada de los límites. Tarda ~1 s en el Uno.
  - Mueve los 4 servos a la vez y proporcionalmente, con un perfil quíntico, hasta esa postura. Si ese camino no es seguro, pasa antes por home.
  - **La punta hace un arco, no una recta.** Es por diseño: se interpolan ángulos, no posiciones de la punta.
- **`tray` + `p x y z`, para seguir una trayectoria:**
  - Divide cada tramo en pasos de 8 mm como máximo **sobre la recta** y calcula la cinemática inversa en cada paso.
  - Para cada paso prefiere la misma phi que el anterior; si no sirve, busca en ±9° y después en ±45°. Rechaza saltos de 15° o más en cualquier servo.
  - Une las posturas con Hermite cúbica (Catmull-Rom; monótona cerca de los límites). Tiene un buffer de 16 nodos, rampas de velocidad y un bucle de 50 Hz que verifica `seguro()` en cada cuadro.
  - **La punta sigue la recta.** Con la misma lógica en el simulador, una subida vertical se desvía 0.1 mm.
- La cinemática inversa solo da **posturas para puntos**. La forma del camino entre puntos la decide la interpolación: en ángulos (`ir`) o en pasos cartesianos (`tray`).

### 0d.4 Primera prueba en el robot real (7-dic): «la recta sale curvada»
- **Trazo:** 2 puntos, de (130, 0, 130) a (130, 0, 172.6). Es una subida vertical de 43 mm.
- **El registro muestra 3 ejecuciones iguales:** `vel 30` → `ir` → `tray` (`En marcha`, `#N 2`, `#N 2`, `#FIN ok`) → `home`. Sin errores ni puntos inalcanzables.
- **Cada ejecución tiene 3 pasos, y solo el del medio es recto.** Simulado:

  | Paso | Comando | Duración | Forma |
  |---|---|---|---|
  | 1 | `ir 130 0 130` | 3.3 s | Arco desde home; se aleja 33 mm de la línea recta |
  | 2 | `tray` + `p 130 0 172.6` | 1.9 s | Recta: x entre 130.0 y 130.1; phi gira de 96° a 69° |
  | 3 | `home` | 1.8 s | Arco que **sigue subiendo** hasta (5.6, 244.5); se aleja 19 mm de la línea recta |

- **Explicación más probable:** la vuelta a home empieza justo donde termina la recta corta y sigue subiendo en arco. A la vista parece una sola subida que se curva. Además, la muñeca gira 27° durante la recta y el brazo entero «parece» curvarse.
- **Detalle sin resolver:** con un trazo de 2 puntos debería haber **un solo** `#N 2` (la web responde `p` + `fin` de una vez). Dos `#N 2` indican que el trazo ejecutado tenía 3 o 4 puntos. Revisar el trazo exacto.

### 0d.5 Sensibilidad a errores de modelo (simulada, subida vertical de 100 mm)
| Error | Curvatura | Inclinación de la línea |
|---|---|---|
| L3 ±15 mm | 1–2 mm | 1–2° |
| Escala de un servo ±5–8 % | 0.3–1 mm | 1–4° |
| Cero de un servo corrido 4° | ~0.1 mm | 4° |
| LED 20 mm fuera del eje del eslabón | ~1 mm | ~10° |

Los errores de calibración o de medidas **inclinan** la recta más de lo que la curvan. Una curva de varios mm no se explica solo con ellos: hay que pensar en la mecánica (juego de engranajes de 1–2° por servo, que son 3–6 mm en la punta; caída por el peso; zona muerta del SG90) o en la vuelta a home.

**L3** (`L3_PUNTA`, 89.1 mm = punta del gancho de GripperArm) es la distancia del eje del servo de la muñeca al punto controlado. Si se monta el LED, hay que medirlo con el brazo recto, cambiarlo en `EstacionBrazo.ino` y volver a subir el sketch. La web lo toma sola con `#INFO`.

### 0d.6 Próximas pruebas en el robot
1. **Recta sin vuelta a home**, escribiendo en el Registro una línea por vez (esperar `#N 2` antes del `p`): `ir 130 0 70` → `tray` → `p 130 0 170` → `fin`. Así el brazo se queda arriba y se ve la recta sola.
2. Si aun así se curva: **prueba quieta con regla**: `ir 130 0 60`, `ir 130 0 110`, `ir 130 0 160`, midiendo x en cada parada. Si x cambia, el problema es de calibración o de medidas.
3. **`vel 10`** y repetir: si la curva se achica, es la dinámica de los servos; si no cambia, es la geometría o el juego de engranajes.
4. **Foto de exposición larga de costado** con el LED, para ver el camino real de la punta.

## 0c. Actualización del 6 de diciembre de 2026: estación de programación

El usuario confirmó que `ParticulaLibre` funciona en el robot. Para la presentación (antes del 13-dic) el proyecto pasa a ser un **brazo programable en línea y fuera de línea**. **La guía completa de cableado, uso y demo está en `GUIA_ESTACION.md`.**

Partes nuevas:
- **`firmware/EstacionBrazo/`:** reemplaza a ParticulaLibre y usa el mismo generador de movimiento.
  - Consola física: joystick en A2/A3/D4; pulsadores PARO D2, GUARDAR D3 y REPRODUCIR D5; LED D8–D11, con D11 para el LED de la punta.
  - Programa de hasta 100 puntos en EEPROM.
  - Protocolo serie para la web: `#OK`/`#ERR`, telemetría `@`, `tray` con pedido de puntos `#N k`.
  - `L3_PUNTA` configurable.
  - Se quitó el comando `corazon` para liberar flash: el sketch queda en 30.9 KB (95 %).
- **`web/`:** se abre con `INICIAR.bat` en Chrome o Edge.
  - Gemelo 3D (three.js) armado con las mallas del FreeCAD en coordenadas de ensamble.
  - Simulador que reproduce el firmware cuadro a cuadro.
  - Validación de alcance y seguridad, gráficas de ángulos y torque (modelo del informe de dinámica).
  - Creación de trazos: figuras, dibujo a mano, SVG y borde de una pieza STL.
  - Envío al robot por Web Serial.
- **Usuario sin robot por ahora.** Todo se probó con el firmware compilado para la PC (Arduino simulado), incluida una prueba de extremo a extremo de la web contra el firmware. En ese momento faltaba probar en el robot el sentido del joystick, el cableado, L3 con el LED y los tiempos reales del Uno (cerrado, ver 0n).

## 0b. Actualización del 4 de diciembre de 2026

**Calibración medida por el usuario** (salida de `tabla`):

| Junta | us0 | us90 | µs/grado |
|---|---|---|---|
| base | 1520 | 2475 | 10.61 |
| hombro | 1580 | 550 | −11.44 |
| codo | 1400 | 2400 | 11.11 |
| muñeca | 1480 | 2430 | 10.56 |

Con estos valores, ±80° caben en 500–2500 µs en las 4 juntas; el hombro llega a 2495 µs en −80°.

**Nuevo sketch `calibracion/ParticulaLibre/`** (seguidor de trayectoria libre):
- La calibración va fija en el código; no usa EEPROM.
- La punta deambula al azar dentro de un elipsoide con centro (115, 0, 120) y semiejes (40, 70, 45) mm. Avanza 8 mm por punto y la dirección gira como máximo ~20° en cada uno.
- La cinemática inversa se calcula de a poco, una `phi` por cuadro de 20 ms, con hasta 8 puntos de adelanto. La reproducción usa Hermite cúbica (Catmull-Rom; monótona cerca de ±80°) con rampas de arranque y frenado.
- Probado en el robot: funciona. A pedido del usuario se subió la velocidad: 25 mm/s inicial, `vel` de 3 a 40 mm/s, servos hasta 40°/s. El paso entre puntos crece con la velocidad (8–16 mm). Simulado hasta 35 mm/s sin que el cálculo se atrase.
- Velocidad inicial 40 mm/s (máxima), a pedido del usuario.
- Comando `corazon [N]`: corazón vertical frente al robot en el plano x = 130, centro z = 125, escala 2.5 (~80 × 72 mm), 36 puntos por vuelta, N vueltas (2 por defecto). Usa el mismo generador y la misma reproducción que `libre`; si no encuentra solución en phi ±9°, busca en ±45°. Simulado: desvío máximo de la punta 0.2 mm, 0 posturas inseguras, ~7.4 s por vuelta.
- Zumbido de los SG90 al quedar quietos: al frenar suave vuelve solo a home (vertical, casi sin carga) y, quieta, la base queda sin pulso.
- Paradas: cualquier texto frena suave; `x` + Enter o un pulsador entre D2 y GND (opcional) frenan de golpe y mantienen la postura; `soltar` apaga los pulsos y para retomar hay que llevar el brazo a home con la mano y escribir `home`.
- Simulado en Python con la misma lógica: 0 posturas inseguras y velocidad de la punta pareja (desviación ~0.6 mm/s a 12 mm/s).
- Compila con avr-gcc para el Uno: 24 KB de flash y 976 B de RAM.
- **No se probó en el robot** ni se midió cuánto tarda `kin::todas` en el Uno; se estimó en ~8–10 ms.

## 0. Estado al 1 de diciembre de 2026 (traspaso a un compañero)

> **Sección histórica.** El proyecto está finalizado y lo que aquí figura como pendiente quedó cerrado: ver **0n**.

**Hecho:**
- Piezas corregidas **impresas**.
- Guía de calibración repasada con el usuario. El orden de pasos está en `calibracion/LEEME_calibracion.md`, sección 3.

**Sketch:**
- Se corrigió un error de compilación en `BrazoSG90.ino` línea 300: se habían colado los caracteres `-+` en `"demo"`.
- **Falta confirmar que ahora compila y sube sin errores.** En el Arduino IDE: ✓ (Verificar) y luego → (Subir).

**Todavía no se ha hecho:**
- Montar los horns.
- Calibrar.
- Probar en el robot real.

**Cableado:**
- Los servos van en los canales **0 base · 1 hombro · 2 codo · 3 muñeca** del PCA9685.
- Muchos diagramas de internet (por ejemplo el de Adafruit) usan los canales 4–7. Si se cablea así, cambia `CANAL[4]` en `BrazoSG90.ino`, línea 17, a `{4, 5, 6, 7}`.
- En cada conector, el cable marrón del SG90 va a GND (fila de abajo).

**Pendientes detectados, no implementados:**
1. **Caso extremo en la calibración de `noventa`:**
   - El horn solo entra cada ~17° (un diente), así que el cero puede quedar hasta ~8.5° descentrado del medio del servo.
   - Si queda descentrado hacia atrás, el +90° puede pedir más de 2500 µs (el límite `US_MAX`) o tocar el tope interno del servo, y no llegar a 90°.
   - Solución propuesta: un comando `menos90` que tome la referencia a −90° y calcule `us90 = us0 − (us − us0)`.
   - Se dejó para hacerlo solo si ocurre.
2. **Límites por junta:**
   - Hoy todas las juntas se limitan a ±80°, suponiendo el cero en el centro del servo.
   - Con un cero descentrado, un pulso puede recortarse a 500 o 2500 µs **sin avisar**, y la punta queda en otro lugar.
   - Hay que calcular los límites de cada junta a partir de su `us0`/`us90` (y de `US_MIN`/`US_MAX`).
   - Conviene hacerlo al escribir el código final.
3. **Mando 8BitDo Ultimate 2 (opcional, idea del usuario):**
   - Lo más simple es conectarlo a la PC y usar un script de Python con `pygame` que mande los comandos `ir`/`linea` por serie.
   - La alternativa es reemplazar el Uno por un ESP32 clásico (WROOM) con la librería Bluepad32. Hay que confirmar que soporta ese mando; probablemente en modo Switch.
   - Un HC-05 no sirve para esto.

**Control PI (laboratorio siguiente):**
- El PI no interviene en la cinemática. Corrige el error casi constante, de ~1° en el hombro, causado por la gravedad y la holgura.
- Usa los potenciómetros externos en A0 y A1.
- Es opcional para el seguidor de trayectorias: ~1° en el hombro son ~3 mm en la punta.

**Nota sobre el zip:** `Brazo_SG90_proyecto.zip`, dentro de esta carpeta, es una copia **vieja** del 30 de noviembre. No incluye esta sección. Usa los archivos sueltos.

## 1. Objetivo

Brazo robótico impreso en 3D que **sigue trayectorias libres en 3D, con la punta en el aire**. La punta no toca ni dibuja nada. Debe recorrer cualquier trayectoria que sea alcanzable y segura; el requisito es literalmente «trayectoria aleatoria posible».

## 2. Hardware

| Componente | Detalle |
|---|---|
| Piezas impresas | Basadas en [grippybot](https://github.com/AryanMadhavVerma/grippybot/tree/main/assembly) (diseño original de Roboteurs), corregidas por nosotros. **No se usa `Finger.STL`** |
| Servos | 4 × **SG90 TowerPro azul** con horn de un brazo y los tornillos del kit |
| Control | **Arduino Uno + PCA9685** por I2C (SDA → A4, SCL → A5). Servos alimentados por **fuente externa de 5 V ≥ 3 A** en V+ del PCA9685 |
| Canales PCA9685 | 0 base · 1 hombro · 2 codo · 3 muñeca |
| Impresora | Bambu Lab X1 Carbon, PLA. **Las piezas corregidas ya están impresas** |

La cadena de piezas es:
- **Base:** cilindro con el servo de la base, vertical.
- **BaseSpin:** disco pegado al horn de la base, con una caja donde va el servo del hombro **echado**.
- **BaseArm:** sujeta el servo del codo.
- **MidArm:** sujeta el servo de la muñeca.
- **GripperArm:** último eslabón y punta. **No lleva servo.**

Cada eslabón tiene una horquilla. Un lado se atornilla al horn del servo anterior; el otro gira sobre un pivote cilíndrico de Ø10 de la pieza anterior.

## 3. Correcciones a los STL (ya impresas)

**Problemas del original:**
- Había que estirar las horquillas 1.9–2.9 mm para montarlas, y quedaban en tensión.
- El horn no entraba.
- Los agujeros de tornillo eran poco profundos o del diámetro incorrecto.

**Medidas de referencia del SG90** (plano oficial TowerPro y tabla de Aranacorp):

| Medida | Valor |
|---|---|
| Cuerpo | 22.7 × 12.2 mm |
| Orejas | 32.3 mm de largo, cara inferior a 15.9 mm, espesor 2.5 mm, tornillos a 27.5 mm |
| Torre de engranajes | Tope a 27.0 mm |
| Eje estriado | Ø4.8, tope a 30.3 mm |
| Horn | Buje Ø7, brazo de 15.5 mm × 2 mm, altura total 5 mm |
| Cara inferior del brazo del horn | 30.0 mm sobre la base del servo |

**Cambios aplicados:**

| Cambio | Detalle |
|---|---|
| Horquillas alargadas | BaseArm +3.8 mm, MidArm +3.3 mm, GripperArm +2.8 mm. Ahora queda ~0.9–1 mm de juego axial en el pivote (intencional) |
| Pivotes | 1.5 mm más largos |
| Agujero del buje del horn | Ø7.6 |
| Ranura del brazo del horn | 6.4 mm |
| Agujero del pivote | Ø10.7 |
| Tornillos | Todos Ø1.8, con profundidad suficiente |
| Cable | Canal agregado en BaseSpin y muescas en la ventana de GripperArm |
| Ventana de GripperArm | 12.9 × 24.4 mm |

Detalle completo en `LEEME.md`. Todo se verificó con un ensamble virtual contra un SG90 modelado (`scripts/modify.py`, `scripts/check.py`).

## 4. Cinemática (fuente: modelo 3D de las piezas corregidas)

**Sistema del mundo:**
- Origen en la mesa, bajo el eje del servo de la base. **Z hacia arriba.**
- **X hacia el frente.** El frente es el lado opuesto al hueco del cable de BaseSpin.
- **Y hacia la izquierda.**

**Constantes** (en `calibracion/BrazoSG90/kin.h`):

| Constante | Valor | Qué es |
|---|---|---|
| `A0` | 5.57 mm | El eje del hombro está así de adelantado respecto al eje de la base |
| `H0` | 49.95 mm | Altura del eje del hombro sobre la mesa. **A confirmar con regla** |
| `L1` | 55.2 mm | Hombro → codo |
| `L2` | 50.2 mm | Codo → muñeca |
| `L3` | 89.1 mm | Muñeca → punta del gancho de GripperArm. **Cambiar si se monta un puntero** |
| `DLAT` | −3.4 mm | Desplazamiento lateral de la punta respecto al plano del brazo |

**Ángulos `q`** (grados). Todos valen 0 en la **postura de calibración**: brazo **recto y vertical**, mirando al frente, con la punta a 244.45 mm de la mesa.

| Ángulo | Junta | Sentido positivo |
|---|---|---|
| `q0` | Base | Gira a la izquierda (antihorario visto desde arriba) |
| `q1` | Hombro | El brazo se inclina hacia el frente |
| `q2` | Codo | Dobla hacia el frente |
| `q3` | Muñeca | Dobla hacia el frente |

**Cinemática directa:**
- `r = A0 + L1·sin(q1) + L2·sin(q1+q2) + L3·sin(q1+q2+q3)`
- `z = H0 + L1·cos(q1) + L2·cos(q1+q2) + L3·cos(q1+q2+q3)`
- `x = r·cos(q0) − DLAT·sin(q0)`
- `y = r·sin(q0) + DLAT·cos(q0)`

**Redundancia:** el brazo tiene 4 grados de libertad para una posición 3D. Sobra uno: `phi`, la inclinación de la punta respecto a la vertical, medida hacia afuera de la base (0 = arriba, 90 = horizontal, 180 = abajo). Como la punta va en el aire y la orientación no importa, el software elige `phi` solo.

**Límites y seguridad** (validados contra un barrido de 2197 posturas del modelo 3D):
- Cada junta entre −80° y +80° (servo de 10° a 170°, para no forzar los topes internos del SG90). Entre eslabones no hay choques ni siquiera a ±90°; la colisión entre eslabones contiguos empieza recién a ±120°.
- Todo el brazo, revisado en la mitad y el extremo de cada eslabón, debe quedar **a 12 mm o más sobre la mesa**.
- A menos de **45 mm** del eje de la base, no debe bajar de **50 mm** de altura.
- Con esta regla no se aceptó ninguna postura con choque.

## 5. Montaje de horns y calibración (decidido con el usuario)

**Montaje:**
1. Todos los servos en el centro: 1500 µs, comando `centro`.
2. Monta cada pieza en el diente más cercano a la postura de calibración:

| Junta | Cómo montarla |
|---|---|
| Base | Brazo mirando al frente |
| **Hombro (servo echado): caso especial** | Horn **apuntando hacia arriba, perpendicular al largo del SG90**, con BaseArm vertical. Así usa sus 180°: de horizontal adelante a horizontal atrás. Si se montara a lo largo, la mitad del recorrido chocaría con la mesa |
| Codo | Horn **a lo largo** del SG90, hacia afuera, con MidArm alineado con BaseArm |
| Muñeca | Igual que el codo, con GripperArm alineado con MidArm |

**Calibración por software:** se calibran en este orden: hombro, codo, muñeca y base. Para cada junta:
1. `j N` para seleccionarla.
2. Ajusta con `+` `-` `]` `[` y guarda el cero con `cero` (postura exacta).
3. Llévala a +90° y escribe `noventa`.
4. Al terminar las 4, escribe `guardar` (EEPROM).

El mapeo es lineal: `us = us0 + (us90 − us0)·q/90`. Se esperan ~±10.5 µs/grado.

Referencias de +90°:

| Junta | Postura en +90° |
|---|---|
| Hombro | Horizontal hacia el frente |
| Codo | MidArm a 90° hacia el frente |
| Muñeca | GripperArm a 90° hacia el frente |
| Base | Girada 90° a la izquierda |

Guía paso a paso para el usuario: `calibracion/LEEME_calibracion.md`.

## 6. Software actual (`calibracion/BrazoSG90/`)

- **`kin.h`:** C++ puro, sin dependencias de Arduino.

| Función | Qué hace |
|---|---|
| `fk` | Cinemática directa |
| `seguro` | Verifica límites y la regla de choques |
| `todas(x,y,z,phi)` | Devuelve hasta 4 soluciones seguras: brazo adelante o inclinado atrás sobre la base, codo a un lado u otro |
| `ikCentrado` | Recorre `phi` de −180 a 180 en pasos de 3° y elige la solución con menor `max|q1..q3|`, la más lejana a los límites. Se usa para reposicionar |
| `ikSeguir` | Busca `phi` en ±15° del anterior, solo entre soluciones que no muevan ningún servo más de 8°, y elige la más centrada. Si no hay, toma la de menor salto en todo el rango. Se usa para trazar |
| `caminoSeguro` | Muestrea 20 puntos de la interpolación en juntas |
| `phiDe`, `costo`, `salto` | Auxiliares |

- **`BrazoSG90.ino`:** usa la librería Adafruit PWM Servo Driver (≥ 2.4), con `setOscillatorFrequency(27000000)` y 50 Hz. Monitor serie a 115200, «Nueva línea».

| Comando | Qué hace |
|---|---|
| `centro` | Todos los servos a 1500 µs |
| `j N`, `+`, `-`, `]`, `[`, `u N` | Ajuste manual de una junta |
| `cero`, `noventa`, `tabla`, `guardar` | Calibración |
| `home` | Postura de calibración |
| `q b h c m` | Mueve a ángulos directos |
| `ir x y z` | Reposiciona: va por juntas a la solución más centrada. Si el camino directo no es seguro, pasa por `home` |
| `linea x y z` | Traza: recta de la punta en pasos de 2 mm (~10–15 mm/s en el Uno). Verifica cada paso y se detiene si no es seguro |
| `demo` | Círculo horizontal de R40 en (110, 0, 130) |
| `quintica b h c m T` | Trayectoria quíntica sincronizada en espacio articular de T ms; envía telemetría cada 50 ms (referencias y ADC de los potenciómetros del hombro en A0 y del codo en A1) entre `INICIO` y `FIN` |
| `adc` | Lectura promediada de los dos potenciómetros, para calibrarlos en q = 0 y q = +90 |
| `pos` | Posición actual |

  Sin calibrar, el sketch no mueve los servos salvo con los comandos manuales.

- **No se traza desde `home`:** es una singularidad, con el brazo totalmente estirado. Por eso siempre se usa `ir` al inicio de la trayectoria y después `linea`.

**Comprobado** (`scripts/kin_mirror.py`, `ik3.py` y `test_sketch.py`, que replican `kin.h` en `float32`):

| Prueba | Resultado |
|---|---|
| Cinemática directa del header vs. modelo 3D | Error 0.000 mm |
| Cinemática inversa | 4295 de 4295 posturas resueltas, error < 0.001 mm |
| Demo | Salto máximo de 0.9° por paso |
| `ir` a 76 puntos aleatorios | Todos OK |
| Movimientos inseguros en todas las pruebas | Ninguno |
| Círculos, hélice y cuadrado vertical | Alcanzables. En algunos hay cambios de postura forzados de hasta ~30° (la rama llega a un límite); se hacen suaves y se verificó que son seguros |
| FreeCAD (`calibracion/Brazo_SG90.FCStd`) | La hoja `Angulos` mueve el modelo y calcula X, Y, Z de la punta, igual que `fk` |

**NO comprobado en ese momento (cerrado, ver 0n):**
- **Que el sketch compile.** No había compilador en la PC; está revisado a mano.
- **Que funcione en el robot real.**

## 7. Decisiones tomadas

| Decisión | Motivo |
|---|---|
| Postura de calibración recta y vertical, no en «L» | Simetría ±80° y menor torque en el hombro (~0.35 kg·cm con el brazo horizontal, de 1.8 que da el SG90) |
| Calibración de dos puntos por junta (`us0` / `us90`) | Captura el centro, el sentido de giro y los µs por grado |
| Separar `ir` (juntas) de `linea` (cartesiano) | Evita saltos desde la singularidad |
| Orientación de la punta libre (`phi` automático) | La punta va en el aire |

## 8. Qué faltaba (plan inicial, cerrado)

> **Sección histórica.** El proyecto está finalizado y lo que aquí figura como pendiente quedó cerrado: ver **0n**.

1. **El usuario calibra y entrega:**
   - La salida de `tabla`: `us0` y `us90` de las 4 juntas.
   - La altura real de la punta en `home` (debería ser ~244 mm).
   - La altura del eje del hombro (debería ser ~50 mm), para ajustar `H0`.
   - Si se monta algo en la punta, su longitud desde el eje de la muñeca, para ajustar `L3`.
2. **Código final del seguidor de trayectorias libres:**
   - Fijar la calibración en el código, sin modo calibración en el uso diario.
   - **Definir con el usuario cómo llegan las trayectorias:**
     - Desde la PC por serie: `ir` + `linea` punto a punto, con un script de Python.
     - Generadas en el Arduino: puntos aleatorios alcanzables, verificados con `ikCentrado`/`seguro`, unidos con `linea`.
     - Un archivo CSV enviado desde la PC.
   - «Trayectoria aleatoria posible» probablemente significa generar puntos aleatorios dentro del alcance seguro y recorrerlos. Hay que confirmarlo.
   - Velocidad: en el Uno, `ikSeguir` cuesta ~100 ms por paso. Si hace falta más rapidez, calcular en la PC y mandar ángulos (`q`), o usar pasos más largos.
3. **Compilar en el Arduino IDE y probar en el robot.** Revisar primero que cada junta se mueva hacia el lado correcto con `q 0 30 0 0`, `q 0 0 30 0`, etc.

## 8b. Informe de dinámica (laboratorio de Robótica)

> **En el repositorio de GitHub ya no se incluye el informe** (docx/pdf ni sus figuras). Desde el 16-dic-2026 tampoco los scripts que solo servían para él (`tablas_informe.py`, `ecuaciones.py`, `simulacion_ensayo.py`, `ejecutar_y_registrar.py`, `analisis_experimental.py`, `seguridad.py`, `seguidor_trayectoria.py`) ni sus resultados (`resultados.json`, `simulacion_4gdl.csv`, `ensayo_modelo_*.csv`); siguen en el historial de git. Los `ensayo_modelo_*.csv` no eran mediciones: los generaba `simulacion_ensayo.py`. El banco usaba un comando `quintica` que el firmware actual no tiene.

En **`doc/evidence/`** queda solo el modelo, que es la base de `web/js/nucleo/dinamica.js` y de la compensación de gravedad de `EstacionBrazo.ino`:
- `parametros_robot.py`: masas, centros de masa e inercias (D-H estándar, q = 0 en la postura de calibración).
- `dinamica_4gdl.py`: modelo M(q) q'' + C(q,q') q' + G(q) = tau.
- `propiedades_masa_cad.py` (con `mallas/`): calcula los parámetros a partir de las mallas del CAD.
- `trayectorias_4gdl.py`: trayectoria quíntica y su dinámica inversa (torques).

## 9. Archivos del repositorio

| Archivo o carpeta | Qué es |
|---|---|
| `README.md` | Presentación del proyecto y cómo usarlo |
| `doc/docs/CONTEXTO.md` | Este documento |
| `doc/docs/GUIA_ESTACION.md` | **Guía actual:** cableado de la consola, firmware, web, demo y qué se verificó |
| `doc/docs/GUIA_CABLEADO.html` | Cableado de la consola dibujado paso a paso (abrir con doble clic en el navegador) |
| `doc/docs/MANUAL_USO_BRAZO.pdf` | Manual de uso: comandos por texto, consola física (joystick y botones) y mensajes del robot |
| `doc/docs/PIEZAS.md` | Cambios a los STL, impresión y montaje |
| `doc/docs/CALIBRACION.md`, `doc/docs/img/` | Guía de calibración y posturas de calibración (0° y +90° de cada junta) |
| `web/` | **Aplicación web actual** (abrir con `INICIAR.bat`, que necesita Python, en Chrome o Edge). `js/` es el código (ver 0j), `modelos/` las mallas del gemelo 3D y la pieza de ejemplo, `vendor/` three.js, `programa_demo.json` el programa de la demo |
| `firmware/EstacionBrazo/` | **Sketch actual** del Uno: consola física y protocolo para la web |
| `firmware/calibracion/BrazoSG90/` | Sketch de calibración (`tabla`, `us0`, `us90`) |
| `firmware/anteriores/` | `PruebaSuave` y `ParticulaLibre`: sketches anteriores. ParticulaLibre funcionó en el robot y su movimiento es la base del firmware actual. **Tienen la calibración del 4-dic (ya no vale): no subirlos al robot así** |
| `firmware/pruebas_pc/` | Banco de pruebas sin robot: firmware compilado para la PC con un Arduino simulado, y prueba de la web contra el firmware |
| `stl/v1/` | Las 5 piezas corregidas (ya impresas) |
| `stl/v2/` | BaseArm, MidArm y GripperArm con el ajuste v2 del 3-dic: los genera `stl/scripts/ajuste_v2.py` a partir de `stl/v1/`. No está documentado si son las impresas |
| `stl/cad/Brazo_SG90.FCStd` | Modelo FreeCAD con ángulos editables. De aquí salen las mallas de `web/modelos/` |
| `stl/referencia/` | STL del SG90 de referencia y del ensamble de verificación, e imágenes del ensamble |
| `stl/scripts/` | Python: `lib.py`, `sg90.py`, `modify.py` (corrige los STL), `ajuste_v2.py` (genera `stl/v2/`), `check*.py` (ensamble y choques), `kin.py` (cadena cinemática del modelo 3D), `coll.py` (barrido de choques), `kin_mirror.py` / `ik2.py` / `ik3.py` / `test_sketch.py` (réplica y pruebas de `kin.h`), `fcprep.py` + `fcbuild.py` (generan el FreeCAD) |
| `doc/evidence/` | Código Python del modelo dinámico (`parametros_robot.py`, `dinamica_4gdl.py`, `propiedades_masa_cad.py` con `mallas/`, `trayectorias_4gdl.py`). Ver 8b |

**Para correr los scripts** se necesita Python con `trimesh`, `manifold3d`, `numpy` y `matplotlib`. Hay que descargar el repo grippybot y dejar sus STL originales en `dl/g/assembly/stl/`, relativo a la carpeta donde se ejecutan; ahí los busca `lib.py`. `fcbuild.py` se ejecuta con FreeCAD 1.x (`freecadcmd`) después de `fcprep.py`.
