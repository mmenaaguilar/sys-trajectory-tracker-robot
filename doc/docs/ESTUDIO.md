# Estudio del sistema (brazo SG90)

Apuntes para entender cómo funciona el sistema por dentro. Se va completando por temas.

---

## Cinemática directa

**Qué es:** pasar de **ángulos** (los 4 servos) a **posición** (x, y, z de la punta, en mm). Responde siempre la misma pregunta: **«¿dónde está la punta (o el brazo) ahora?»**. Los movimientos, en cambio, usan la **cinemática inversa** (de posición a ángulos).

### Fórmulas (`firmware/EstacionBrazo/kin.h › fk`, copia en `web/js/nucleo/kin.js`)
Ejes: origen en la mesa bajo el eje de la base, X al frente, Z hacia arriba. Los ángulos se miden **desde la vertical** (0 = brazo recto hacia arriba), por eso lo horizontal va con `sin` y lo vertical con `cos`.

Medidas: A0 = 5,57 mm (hombro adelante del eje de la base), H0 = 49,95 mm (altura del hombro), L1 = 55,2, L2 = 50,2, L3 = 89,1 mm (eslabones), DLAT = −3,4 mm (la punta corrida hacia un costado).

```
a1 = q1      a12 = q1+q2      a123 = q1+q2+q3   (= φ, inclinación de la punta)

r = A0 + L1·sin(a1) + L2·sin(a12) + L3·sin(a123)     ← distancia horizontal en el plano del brazo
z = H0 + L1·cos(a1) + L2·cos(a12) + L3·cos(a123)     ← altura
x = r·cos(q0) − DLAT·sin(q0)                         ← la base gira el plano
y = r·sin(q0) + DLAT·cos(q0)
```
Cada eslabón suma su proyección y los ángulos se acumulan (el codo se mide respecto del hombro, la muñeca respecto del codo).

**Ejemplo, home** (`q = [0, 0, 0, 0]`): r = 5,57; z = 49,95 + 55,2 + 50,2 + 89,1 = 244,45 → la punta está en **(5,6, −3,4, 244,5) mm**, arriba del todo.

### De dónde salen los ángulos
El firmware **no mide** los ángulos (el SG90 no informa su posición). Usa `q[]`: **los últimos ángulos que él mismo mandó** a los servos. Consecuencias:
- Si el brazo se mueve por otra causa (lo empujan, un servo se queda atrás por el peso o el juego), el firmware no se entera.
- Después de «Soltar servos», `q[]` ya no representa nada (el brazo cayó libre): por eso solo se acepta `home`, que vuelve a una postura conocida.

### Cuándo se usa — en el firmware (Arduino)
1. **Al empezar `tray` o REPRODUCIR** (`recorrer()`): una vez, para saber desde dónde sale la primera recta. En la práctica no arranca desde home: la web manda antes `ir` al primer punto, así que da ese punto. **Al reanudar** (sin `ir`) da el punto exacto donde frenó, y por eso el dibujo sigue continuo.
2. **Al empezar a mover el joystick** (`moverJoystick()`): una vez, para tener el punto de partida (después le va sumando velocidad × 20 ms). Si da **z > 200 mm** (brazo estirado, home), primero va con `ir` a la zona de trabajo (115, 0, 120) y la calcula otra vez. Solo el joystick hace esta comprobación: avanza de a pasitos (no deja estirar el codo bajo 8° ni saltos de más de 2°) y desde el brazo recto, que es una singularidad, quedaría trabado.
3. **Botón GUARDAR** (`guardarPuntoActual()`): convierte la postura actual en x, y, z para guardarla en la EEPROM (en décimas de mm).
4. **Comando `pos`** (`imprimirPos()`): muestra ángulos y posición de la punta (para depurar).
5. **Por dentro de `seguro()`**, en cada cuadro y en cada solución de la cinemática inversa: con la misma trigonometría calcula la mitad y el extremo de **cada eslabón**, para que ninguno baje de 12 mm sobre la mesa ni toque la base.
6. **Por dentro de `phiDe()`**: calcula la parte «r» para saber hacia qué lado apunta la punta y obtener la **inclinación φ actual**, punto de partida para elegir posturas parecidas al empezar una trayectoria.

**No la usa:**
- **`ir x y z`**: calcula la inversa del destino y va de **ángulos actuales** a **ángulos destino** con el quíntico; no necesita la posición de partida.
- **Durante** `tray` y el joystick: el firmware ya sabe dónde está la punta porque él decide el punto siguiente; para cada punto usa la **inversa**.

### Cuándo se usa — en la web
7. **Estela de la punta en 3D**: el Arduino manda los **ángulos** (`@ q0 q1 q2 q3`, cada 100 ms, en décimas de grado), no la posición; la web calcula la punta con su copia de la cinemática directa.
8. **Grabar en modo Joystick**: cada ángulo que llega se convierte en un punto del recorrido.
9. **Reanudar**: saber dónde quedó el brazo al frenar.

**No la usa:** el **gemelo 3D**, que gira cada pieza con su ángulo directamente (igual que el brazo real).

### Resumen
| Dónde | ¿Cinemática directa? | Para qué |
|---|---|---|
| Inicio de `tray` / REPRODUCIR | Sí, una vez | Desde dónde sale la primera recta |
| Inicio del joystick | Sí, una vez (dos si arranca en home) | Punto de partida |
| Botón GUARDAR | Sí | Guardar el punto en mm |
| Comando `pos` | Sí | Mostrar la posición |
| `seguro()` (cada cuadro) | Sí, por eslabón | No chocar con la mesa ni la base |
| `phiDe()` | Sí, parcial | Inclinación actual de la punta |
| `ir` | No | Va de ángulos a ángulos |
| Durante `tray` / joystick | No (usa la inversa) | De punto a ángulos |
| Web: estela, grabar joystick, reanudar | Sí | Saber dónde está la punta |
| Web: gemelo 3D | No | Gira las piezas con los ángulos |
