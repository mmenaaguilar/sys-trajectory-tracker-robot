# Grippy Bot adaptado al SG90 (TowerPro azul)

> **Estación de programación (firmware + web + demo):** ver [`GUIA_ESTACION.md`](GUIA_ESTACION.md).

Base: STL de https://github.com/AryanMadhavVerma/grippybot/tree/main/assembly (diseño original de Roboteurs). No se incluye `Finger.STL`.

## Archivos

| Carpeta | Contenido |
|---|---|
| `hardware/stl/` | Las 5 piezas corregidas, ya orientadas y apoyadas en la cama (z = 0) |
| `hardware/stl_v2/` | BaseArm, MidArm y GripperArm con el ajuste v2 del 3-dic (los genera `hardware/scripts/ajuste_v2.py` a partir de `hardware/stl/`) |
| `hardware/cad/Brazo_SG90.FCStd` | Modelo de FreeCAD del brazo ensamblado |
| `hardware/referencia/SG90_con_horn_referencia.stl` | Modelo del SG90 con su horn de un brazo, hecho con las medidas de la hoja técnica |
| `hardware/referencia/ensamble_brazo_verificacion.stl` | Brazo ensamblado virtualmente: piezas + servos + horns (solo para revisar, no se imprime) |
| `hardware/referencia/*.png` | Vistas del ensamble |
| `hardware/scripts/` | Scripts en Python (manifold3d + trimesh) que generan y verifican todo. Parten de los STL originales de grippybot, que no vienen en el repositorio: `lib.py` los busca en `dl/g/assembly/stl/` |

## Medidas usadas del SG90

Fuentes: plano oficial TowerPro (A–F), hoja técnica TowerPro SG90 y tabla de Aranacorp.

| Medida | Valor |
|---|---|
| Cuerpo (largo × ancho × alto de la caja) | 22.7 × 12.2 × 22.7 mm |
| Orejas: largo total / altura de la cara inferior / espesor | 32.3 / 15.9 / 2.5 mm |
| Separación de los tornillos de las orejas | 27.5 mm |
| Eje respecto al centro del cuerpo | 5.5 mm |
| Tope de la torre de engranajes | 27.0 mm |
| Tope del eje estriado (Ø4.8) | 30.3 mm |
| Horn de un brazo: buje / brazo / espesor / alto total | Ø7 / 15.5 / 2.0 / 5.0 mm |
| Cara de apoyo del brazo del horn (sobre la base del servo) | 30.0 mm |

## Problemas encontrados y cómo se corrigieron

### 1. La pieza quedaba estirada

Cada brazo abraza el servo anterior con una horquilla:
- De un lado, la pierna se atornilla al horn.
- Del otro, la pierna gira sobre un pivote cilíndrico de Ø10.

En el original, la horquilla era más corta que la distancia real entre la cara del horn y el pivote. Por eso había que abrirla para montarla y quedaba en tensión. En la simulación, la pierna invadía la otra pieza esta cantidad:

| Unión | Original (había que estirar) | Corregido (holgura libre) |
|---|---|---|
| BaseSpin → BaseArm | 2.9 mm | 0.9 mm |
| BaseArm → MidArm | 2.4 mm | 0.9 mm |
| MidArm → GripperArm | 1.9 mm | 0.9 mm |

- **Corrección:** se alargó la curva de cada horquilla del lado del horn: BaseArm +3.8 mm, MidArm +3.3 mm, GripperArm +2.8 mm. Se insertó un tramo recto en la curva; nada más cambia de lugar.
- **Pivotes:** los pivotes de BaseSpin, BaseArm y MidArm son 1.5 mm más largos. Así la pierna sigue bien enganchada aunque el horn quede unas décimas más alto o más bajo.

### 2. El horn no entraba

- Agujero para el buje del horn: Ø7.0 → **Ø7.6**. El buje mide Ø7.0, y el agujero era exacto.
- Ranura donde encaja el brazo del horn, entre las dos orejitas: 5.0 → **6.4 mm** de ancho.
- Agujero de la pierna del pivote: Ø10.5 → **Ø10.7**.

### 3. Tornillos de las orejas (agujeros poco profundos o del diámetro incorrecto)

Todos los agujeros quedan en **Ø1.8**, el piloto para los tornillos autorroscantes de Ø2 que vienen con el SG90. Antes eran de Ø1.0, Ø1.5 o Ø2.0.

| Pieza | Cambio |
|---|---|
| BaseArm, MidArm | Uno de los dos agujeros solo atravesaba una placa de 3 mm. Se agregó un bloque detrás de la placa y ahora tiene unos 8 mm. |
| BaseSpin | Los agujeros eran de Ø1.0. Se agregó una nervadura interior para que el agujero de Ø1.8 no rompa la pared. |
| GripperArm | Los agujeros eran de Ø2.0 y ahora atraviesan la pieza. |
| Base | Los agujeros eran de Ø2.0. |

### 4. Alojamientos y cable

| Pieza | Comprobación o cambio |
|---|---|
| BaseArm, MidArm | La ventana del servo (24.1 × 12.9) ya tenía buena holgura y no se tocó. Se confirmó el espacio a lo largo (~5.6 mm del lado del cable) y el hueco de salida del cable; están bien. |
| BaseSpin | El hueco de salida del cable existe, pero el extremo del servo quedaba a solo 0.8 mm de esa pared y el cable no tenía por dónde bajar. Se agregó un canal de 1.6 mm en la pared interior que llega hasta el hueco. |
| GripperArm | La ventana medía 12.5 × 24, demasiado justa para un cuerpo de 12.2. Ahora mide **12.9 × 24.4** y tiene una muesca abajo en cada extremo para el cable. |
| Base | El alojamiento ya era correcto. Solo cambiaron los agujeros. |

**Verificación:** con el SG90 de referencia, cada servo entra en su pieza sin interferencias, cable incluido. Cada articulación se probó girando de 0° a 180°. Está libre de 60° a 180° (180° = brazo recto). De 0° a 30° choca porque el brazo se pliega sobre sí mismo, un tope físico que también tenía el original.

## Impresión (Bambu Lab X1 Carbon, PLA)

- **Calidad:** capa de 0.2 mm, **3 paredes** (importante para que los tornillos agarren) y 20–25 % de relleno.
- **Orientación:** usa la de los STL tal como vienen.

| Pieza | Orientación | Soportes |
|---|---|---|
| BaseArm, MidArm, GripperArm | Acostadas sobre la cara plana de 16 mm | No necesitan |
| Base | Boca abajo, con la cara superior en la cama | No necesita |
| BaseSpin | Con el disco en la cama | Activa soportes en árbol solo desde la placa, para el pivote cilíndrico que queda horizontal |

- **Antes de imprimir todo:** imprime primero **MidArm** y pruébalo con dos servos. Si encaja, imprime el resto.

## Montaje

1. Centra cada servo en 90° (pulso de ~1.45–1.5 ms) antes de poner el horn.
2. Mete el servo por la ventana hasta que las orejas apoyen. Atorníllalo con los tornillos largos del kit.
3. Pon la horquilla de la siguiente pieza:
   - Mete primero la pierna del pivote en el cilindro.
   - Luego apoya la otra pierna sobre el eje.
   - Mete el buje del horn por el agujero de Ø7.6, con el brazo del horn en la ranura, y atorníllalo al eje.
4. La pierna del pivote queda con ~1 mm de juego axial. Es intencional: no debe quedar presionada.
