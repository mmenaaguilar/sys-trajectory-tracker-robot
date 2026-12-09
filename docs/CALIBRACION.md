# Calibración del brazo SG90 (seguidor de trayectorias 3D)

## Archivos

| Archivo | Para qué |
|---|---|
| `Brazo_SG90.FCStd` | Modelo en FreeCAD con las piezas corregidas, los 4 servos y sus horns, y una hoja `Angulos` para mover cada junta |
| `BrazoSG90/BrazoSG90.ino` + `kin.h` | Sketch para Arduino Uno + PCA9685: calibración, cinemática inversa y trayectorias |
| `posturas_calibracion.png` | Cómo debe verse cada junta en 0° y en +90° |
| `postura_calibracion_3d.png` | Postura de calibración en 3D |

## 1. Postura propuesta: todo recto y vertical

Con **todos los servos en su punto medio (q = 0)**, el brazo queda **recto, vertical y mirando al frente**.

**Por qué esta postura:**
- **Se verifica fácil:** basta una escuadra o un nivel. Todo queda vertical o alineado.
- **Cada junta trabaja en ±80°** (servo de 10° a 170°, sin forzar sus topes internos). Comprobé en el modelo 3D que entre eslabones no hay choques ni siquiera a ±90°. Solo puede tocar la mesa o la base, y eso lo bloquea el software.
- **Es la postura de menor esfuerzo** para el servo echado (el del hombro, en BaseSpin), porque el peso del brazo cae sobre su eje. Con el brazo totalmente horizontal necesita unos 0.35 kg·cm, de los 1.8 kg·cm que da el SG90.
- **La cinemática inversa queda simétrica:** adelante, atrás, arriba y abajo.

**Convenciones** (mismas en el sketch, FreeCAD y la tabla):

| Concepto | Definición |
|---|---|
| **Frente (+X)** | Lado **opuesto al hueco del cable de BaseSpin** |
| **Lados** | El horn del hombro queda a la **izquierda** del robot (+Y). Z es hacia arriba y el origen está en la mesa, bajo el eje de la base |
| Base `q0` positivo | Gira a la izquierda (antihorario visto desde arriba) |
| Hombro, codo, muñeca positivos | Doblan **hacia el frente** |
| `phi` | Inclinación de la punta respecto a la vertical: 0 = arriba, 90 = horizontal hacia afuera, 180 = abajo |

**Medidas del modelo** (en `kin.h`):

| Constante | Valor | Qué es |
|---|---|---|
| `H0` | 49.95 mm | Altura del eje del hombro sobre la mesa |
| `A0` | 5.57 mm | El eje del hombro está así de adelantado respecto al eje de la base |
| `L1` | 55.2 mm | Hombro → codo |
| `L2` | 50.2 mm | Codo → muñeca |
| `L3` | 89.1 mm | Muñeca → punta del gancho de GripperArm |
| — | 244.5 mm | Altura de la punta en la postura de calibración |

## 2. Conexiones

| PCA9685 | Arduino Uno / fuente |
|---|---|
| VCC | 5V del Uno (solo la lógica) |
| GND | GND (común con la fuente) |
| SDA / SCL | A4 / A5 |
| **V+ (bornera)** | **Fuente externa de 5 V, mínimo 3 A.** No alimentes los servos desde el Uno |

Canales: **0 base · 1 hombro (servo en BaseSpin) · 2 codo (servo en BaseArm) · 3 muñeca (servo en MidArm)**. GripperArm no lleva servo.

Librería: *Adafruit PWM Servo Driver Library*, versión 2.4 o mayor, desde el Gestor de librerías.

## 3. Paso a paso

Prepara el sketch:
1. Sube `BrazoSG90.ino` con `kin.h` en la misma carpeta.
2. Abre el Monitor serie a **115200**, con fin de línea **"Nueva línea"**.
3. Sin calibrar, el sketch no mueve nada.

### a) Centrar los servos y montar los horns
1. Escribe `centro`. Los 4 servos van a 1500 µs, su punto medio, y se quedan firmes.
2. En cada junta, saca el tornillo del horn y levanta la pieza del eje estriado.
3. Vuelve a meterla en el diente que deje el brazo **lo más recto posible**:

   | Junta | Cómo debe quedar |
   |---|---|
   | Base | El brazo mirando al frente (BaseSpin con el hueco del cable hacia atrás) |
   | Hombro | BaseArm vertical, perpendicular al disco |
   | Codo | MidArm alineado con BaseArm |
   | Muñeca | GripperArm alineado con MidArm |

4. Atornilla.

Cada diente mueve el horn unos 15–18°, así que no quedará perfecto. Lo que falte se corrige en el paso b).

### b) Ajuste fino de cada junta

Calíbralas en este orden: **hombro, codo, muñeca y base**.

Para cada una:
1. `j N` para seleccionarla.
2. Ajusta con `+` / `-` (±10 µs) y `]` / `[` (±1 µs) hasta que quede **exactamente** en la postura de calibración. Escribe `cero`.
3. Ajusta hasta que quede en **+90°** (tabla de abajo). Escribe `noventa`. La junta vuelve sola a su cero.

| Junta | `cero` (q = 0) | `noventa` (q = +90) |
|---|---|---|
| `j 1` hombro | BaseArm vertical (nivel o escuadra) | BaseArm **horizontal hacia el frente** |
| `j 2` codo | MidArm alineado con BaseArm | MidArm a 90° de BaseArm, **hacia el frente** |
| `j 3` muñeca | GripperArm alineado con MidArm | GripperArm a 90° de MidArm, **hacia el frente** |
| `j 0` base | Brazo mirando al frente | Girado **90° a la izquierda** |

**Si al subir los µs la junta se va hacia atrás,** bájalos hasta llegar a +90° hacia adelante. El sketch guarda el sentido de giro de cada servo automáticamente.

**Para la base,** dibuja una cruz en un papel bajo el robot: una línea al frente y otra a la izquierda.

### c) Guardar y probar
1. Escribe `tabla`. Cada junta debe dar unos **±10.5 µs por grado**. Si una no está entre 6.7 y 14.4, repite su `noventa`.
2. Escribe `guardar`. Queda en la EEPROM y no hay que repetirlo al reiniciar.
3. Prueba en este orden:
   - `home`
   - `q 0 30 30 30`
   - `ir 120 0 120`, luego `linea 120 40 120`
   - `demo`: un círculo horizontal de 40 mm de radio.

### d) Verificación con regla
1. En `home`, la punta debe quedar a **~244 mm** de la mesa.
2. Si mides otra altura del eje del hombro (por cómo quedó pegado el horn de la base), cambia `H0` en `kin.h`.
3. Si montas un lápiz o puntero, mide desde el eje de la muñeca hasta la punta y pon ese valor en `L3`.

## 4. Seguridad (automática en el sketch)

El sketch verifica cada postura antes de moverse; también lo hacen `ir` y `demo` en todo el recorrido. Una postura se acepta solo si:
- **Cada junta** está entre −80° y +80°.
- **Todo el brazo** queda a **12 mm o más** sobre la mesa.
- **Cerca de la base,** a menos de 45 mm de su eje, el brazo no baja de **50 mm**.

Validé esta regla contra 2197 posturas del modelo 3D: no aceptó ninguna que choque.

## 5. Seguir trayectorias

Hay dos comandos de movimiento, y conviene usarlos juntos:

| Comando | Qué hace | Cuándo usarlo |
|---|---|---|
| `ir x y z` | Va al punto moviendo las juntas, en la postura **más cómoda**: la que deja más margen hasta los límites. Verifica todo el camino y, si no es seguro, pasa por la postura de calibración | Para llegar al **inicio** de una trayectoria |
| `linea x y z` | La punta va **en línea recta** hasta el punto, en pasos de 2 mm (~10–15 mm/s en el Uno). Verifica cada paso antes de moverse y, si el siguiente sale del alcance, **se detiene ahí** | Para **trazar** |

**Por qué no trazar desde la postura de calibración:** esa postura tiene el brazo totalmente estirado. Una recta que sale de ahí obliga a girar los servos muy rápido. Por eso primero `ir` y después `linea`.

**Cómo elige la postura:** solo das la posición. El sketch elige la inclinación de la punta (`phi`) para que los servos se muevan de forma continua y lo más lejos posible de sus límites.

**Saltos forzados:** en algunos puntos la postura actual llega a un límite y no hay forma continua de seguir. Ahí cambia de postura con un movimiento suave (hasta ~30°), y la punta se sale un momento de la recta. Comprobé que esas transiciones son seguras.

**Ejemplo de uso desde la PC:**
1. Manda `ir` al primer punto.
2. Manda `linea` a cada punto siguiente.
3. El Arduino responde con la posición al terminar cada línea; úsalo como confirmación antes de enviar la siguiente.

**Comprobado en simulación**, con la misma lógica del sketch:

| Prueba | Resultado |
|---|---|
| `demo` desde la postura de calibración: `ir` al inicio + círculo horizontal de R40 en (110, 0, 130) | Completo, salto máximo 0.9° por paso |
| Círculos de R25–40 en (80–150, 0, 50–180) | Todos alcanzables |
| Hélice en (115, 0, 70→160) | Alcanzable |
| Cuadrado vertical de 80 × 80 mm en x = 130 | Alcanzable |
| `ir` a 76 puntos aleatorios | Todos OK, sin posturas inseguras en el camino |

## 6. Modelo FreeCAD

1. Abre `Brazo_SG90.FCStd` y la hoja **Angulos**.
2. Cambia los valores de `q` (columna B, filas 2–5) y recalcula (Ctrl+R).
3. El brazo se mueve, y la hoja calcula la posición de la punta (X, Y, Z).
4. Esa posición coincide exactamente con lo que calcula el Arduino; lo comprobé en varias posturas.

## Qué está comprobado y qué no

| Comprobado | |
|---|---|
| Cinemática del sketch = modelo 3D | Error 0.000 mm |
| Cinemática inversa | Resolvió 4295 de 4295 posturas, error < 0.001 mm (en `float`, igual que el Uno) |
| Comandos `ir` / `linea` / `demo` | Simulados con la misma lógica: ningún movimiento pasa por una postura insegura |
| Regla de seguridad vs. modelo | No acepta posturas con choque |
| FreeCAD | Las posturas probadas coinciden con el Arduino |

| **No** comprobado | Motivo |
|---|---|
| Que el sketch compile | No tenía compilador en esta PC. Revisé el código a mano; compílalo en el Arduino IDE y, si marca algún error, pásamelo |
| Prueba en el robot real | Las medidas son las del modelo. El sentido de giro de cada servo no importa: lo resuelve la calibración |
