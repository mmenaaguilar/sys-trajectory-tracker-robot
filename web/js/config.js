// ===================================================================================================
// CONFIGURACION GENERAL de la Estacion de programacion: los valores que usan varios archivos o que
// alguien querria ajustar. Los parametros propios de un solo archivo (medidas del brazo, constantes
// del simulador, masas del modelo dinamico, colores de la escena...) estan al principio de ese archivo,
// en su bloque "PARAMETROS DE ESTE ARCHIVO".
//
// «= firmware»: el mismo valor esta en firmware/EstacionBrazo/EstacionBrazo.ino; si se cambia aqui,
// hay que cambiarlo tambien alla (y volver a subir el sketch).
// ===================================================================================================

export const CONFIG = {
  // velocidad de la punta y pausa entre puntos (pestaña Configuración › Movimiento)
  movimiento: {
    velDefecto: 30,      // mm/s  = firmware (velMm)
    velMin: 3,           // mm/s  = firmware (comando 'vel', de 3 a 40)
    velMax: 40,          // mm/s  = firmware
    pausaDefecto: 0,     // s; 0 = recorrido continuo. Solo la usa la web
    pausaMax: 3,         // s
    pausaPaso: 0.25,     // s
  },

  // ajuste de los servos (pestaña Configuración › Ajuste de los servos). Probados en el robot el 8-dic-2026
  servos: {
    vibDefecto: 1.5,     // grados  = firmware (vibA)
    vibMax: 3,
    vibPaso: 0.5,
    compDefecto: 0,      // grados por kg·cm  = firmware (compK)
    compMax: 60,
    compPaso: 5,
  },

  // largo del ultimo eslabon: del eje del servo de la muñeca a la punta (o al LED)
  punta: {
    L3: 89.1,            // mm  = firmware (L3_PUNTA). Al conectar se lee del robot
  },

  // conexion USB con el Arduino
  serie: {
    baudios: 115200,     // = firmware (Serial.begin)
    esperaListo: 6000,   // ms: al abrir el puerto el Uno se reinicia y dice #LISTO
    esperaInfo: 4000,    // ms: respuesta a 'info' al conectar
    esperaAjuste: 3000,  // ms: respuesta a 'vib' y 'comp'
  },

  // reanudar despues de Frenar suave o PARO
  reanudar: {
    distMaxTramo: 8,     // mm: si el brazo quedo mas lejos del trazo, vuelve primero al ultimo punto dibujado
    empateTramo: 0.5,    // mm: cerca de un vertice gana el tramo siguiente
  },

  // nombres y colores de las 4 juntas (graficas, tablas)
  juntas: {
    nombres: ['base', 'hombro', 'codo', 'muñeca'],
    colores: ['#338ced', '#e76624', '#00a888', '#d28e05'],
  },

  // particula libre (pestaña Crear): zona donde deambula la punta, la misma de firmware/anteriores/ParticulaLibre
  particula: {
    centro: [115, 0, 120],     // mm
    semiejes: [40, 70, 45],    // mm (x adelante, y a los lados, z arriba)
    duracion: 30,              // s; 0 = hasta detenerla
    previaSeg: 30,             // s de recorrido en la vista previa sin robot
    semiejeMin: 10,            // mm: limites al agrandar o achicar la zona
    semiejeMax: 150,
  },

  // modo Joystick: la web solo escucha y graba el recorrido que hace la punta con la consola fisica
  joystick: {
    pasoMin: 1,                // mm: solo se suma un punto si la punta se movio al menos esto
    tolSimplificar: 0.5,       // mm: al detener, los tramos casi rectos se simplifican con esta tolerancia
    maxPuntos: 3000,           // al llegar aqui la grabacion se detiene sola
    quietoMs: 600,             // sin cambio de angulos por este tiempo = quieto
  },

  // claves con las que se guarda en el navegador (localStorage)
  guardado: {
    programa: 'estacion.programa',
    ajuste: 'estacion.ajuste',
    particula: 'estacion.particula',   // zona y duracion de la particula libre
    tarjetas: 'estacion.tarjetas',     // que tarjetas del panel estan plegadas
  },
};
