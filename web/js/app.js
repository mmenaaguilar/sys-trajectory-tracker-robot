// Estacion de programacion: punto de entrada. Crea la escena 3D y la conexion con el robot, conecta los
// modulos de ui/ y carga el programa guardado.
//
// Estructura de js/:
//   config.js   configuracion general (velocidad, servos, L3, puerto serie, guardado...)
//   nucleo/     logica sin pantalla: cinematica, simulador del firmware, dinamica, figuras
//   robot/      conexion USB (Web Serial) y protocolo del Arduino
//   ui/         pantalla: una pieza por pestaña o zona (programa, crear, configuracion, registro,
//               ejecucion, conexion, simulacion), la escena 3D y las graficas
import * as kin from './nucleo/kin.js';
import { E } from './ui/estado.js';
import { $ } from './ui/util.js';
import { Escena } from './ui/robot3d.js';
import { crearRobot, actualizarConexion, iniciarConexion } from './ui/conexion.js';
import { iniciarPrograma, cargarProgramaGuardado, actualizarCursor, despuesDeCambio, dibujarTodo, deshacer, borrarPuntoSeleccionado } from './ui/programa.js';
import { iniciarCrear } from './ui/crear-ui.js';
import { iniciarSimulacion, play, pausa } from './ui/simulacion.js';
import { iniciarConfiguracion, renderConsola } from './ui/configuracion.js';
import { iniciarEjecucion, paro } from './ui/ejecucion.js';
import { iniciarRegistro } from './ui/registro.js';
import { iniciarParticula } from './ui/particula-ui.js';   // modulo independiente: particula libre
import { iniciarJoystick } from './ui/joystick-ui.js';     // modulo independiente: modo Joystick (solo escucha)
import { iniciarModos } from './ui/modos.js';
import { iniciarPestanas } from './ui/pestanas.js';
import { iniciarTarjetas } from './ui/tarjetas.js';

// escena 3D y robot
E.escena = new Escena($('tres'));
await E.escena.cargarRobot('modelos/');
E.robot = crearRobot();

// cada modulo conecta sus botones
iniciarPrograma();
iniciarSimulacion();
iniciarPestanas();
iniciarCrear();
iniciarConexion();
iniciarEjecucion();
iniciarConfiguracion();
iniciarRegistro();
iniciarParticula();
iniciarJoystick();
iniciarModos();   // el selector de modo de la barra, con los modos que se registraron
iniciarTarjetas(); // tarjetas plegables y ayudas (i) del panel derecho

// ---------------- teclado ----------------
window.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' && e.key !== 'Escape') return;
  if (e.key === 'Escape') { paro(); E.sel.punto = -1; dibujarTodo(); }
  else if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); deshacer(); }
  else if (e.key === 'Delete' && E.sel.trazo >= 0 && E.sel.punto >= 0) borrarPuntoSeleccionado();
  else if (e.key === ' ') { e.preventDefault(); E.rep.activa ? pausa() : play(); }
});

// ---------------- inicio ----------------
cargarProgramaGuardado();
actualizarConexion();
actualizarCursor(E.escena.posCursor(), false);
renderConsola();
despuesDeCambio();
window.estacion = { prog: () => E.prog, sim: () => E.sim, escena: E.escena, kin, robot: E.robot, E };   // para depurar desde la consola
