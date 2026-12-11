// Estado compartido de la estacion: lo leen y lo cambian varios modulos de ui/. Todo vive en un solo
// objeto (E) para que un cambio hecho en un modulo lo vean los demas (por ejemplo E.prog = ... al abrir).
import { CONFIG } from '../config.js';

export const E = {
  // programa y edicion
  prog: { trazos: [] },             // { trazos: [{ nombre, puntos: [[x,y,z], ...] }], pieza? }
  sel: { trazo: -1, punto: -1 },    // trazo y punto seleccionados (-1 = ninguno)
  historial: [],                    // para deshacer (JSON de { prog, sel })

  // simulacion
  sim: null,                        // resultado de simularPrograma: { frames, problemas, duracion }
  estadoTrazos: [],                 // por trazo: { malDesde } = primer punto con problemas
  rep: { activa: false, i: 0, vel: 1, ultimo: 0 },   // reproduccion de la simulacion en la vista 3D

  // robot
  ocupado: false,                   // el robot esta ejecutando algo pedido desde la web
  ledRobot: false,                  // el LED de la punta esta encendido (dibujando)
  robotQ: null,                     // ultimos angulos que reporto el robot (@)
  consolaPuntos: [],                // puntos guardados en la EEPROM del robot (consola fisica)

  // ejecutar y reanudar
  marca: null,                      // por donde va la ejecucion: { trazo, punto, modo, base, enviados }
  reanudar: null,                   // donde seguir tras frenar: { trazo, punto, firma }
  detenerPrograma: false,           // Frenar o PARO pedidos: corta tambien las pausas entre puntos

  // ajuste guardado en el navegador (vibracion, compensacion, pausa entre puntos)
  ajuste: { vib: CONFIG.servos.vibDefecto, comp: CONFIG.servos.compDefecto, pausa: CONFIG.movimiento.pausaDefecto },

  // modos de trabajo (ui/modos.js): el ▶ de la barra actua segun el modo activo
  modo: 'programa',
  modos: {},
  // quien mas escucha al robot (ademas de conexion.js): modulos como ui/joystick-ui.js se anotan aqui
  oyentes: { angulos: [], evento: [] },   // fn(q) por cada '@'; fn(tipo, arg) por cada '#...'

  // objetos que crea app.js al arrancar
  escena: null,                     // ui/robot3d.js › Escena
  robot: null,                      // robot/serie.js › Robot
};
