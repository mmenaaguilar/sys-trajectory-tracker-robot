// Modo Joystick (modulo independiente). La consola fisica (joystick y pulsadores del Arduino) tiene el
// control y la web SOLO ESCUCHA: no manda nada que se lo quite (▶, Home, Soltar, la consola de Configuración
// y el Registro quedan apagados; PARO sigue activo). Graba el recorrido de la punta a partir de los angulos
// que informa el Arduino (@, cada 100 ms mientras se mueve) y lo deja como «Último recorrido», que
// «Guardar en Programa» pasa a Programa (alli ▶ lo repite exacto).
//
// No cambia el firmware: el Arduino ya atiende el joystick cuando la web no le manda nada. Al entrar al modo
// (o al conectar estando en el) se manda una sola vez «consola 1» (por si estaba apagada) e «info» (para
// saber si detecta el joystick). Usa los enganches genericos: soloEscucha en el registro de modos
// (ui/conexion.js apaga los botones) y E.oyentes (angulos y eventos del robot).
import * as THREE from 'three';
import * as kin from '../nucleo/kin.js';
import { CONFIG } from '../config.js';
import { E } from './estado.js';
import { $, aviso } from './util.js';
import { tarea } from './conexion.js';
import { cambio, actualizarCursor } from './programa.js';
import { registrarModo } from './modos.js';
import { pestana } from './pestanas.js';
import { enviarAjuste } from './configuracion.js';
import { listaGuardados, modalAyuda } from './recorridos.js';

// ===== PARAMETROS DE ESTE ARCHIVO =====
const TAG_LINEA = 'joystickGrabado';   // capa de la escena 3D
const COLOR_LINEA = 0x5ad1ff;
// icono del modo en el selector de la barra: una palanca
const ICONO = '<svg viewBox="0 0 24 24"><rect x="4" y="15" width="16" height="5" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 15V8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="6" r="2.6" fill="currentColor"/></svg>';

const P = () => CONFIG.joystick;
const activo = () => E.modo === 'joystick';
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const red = p => p.map(v => Math.round(v * 10) / 10);
const hora = () => { const h = new Date(); return `${String(h.getHours()).padStart(2, '0')}:${String(h.getMinutes()).padStart(2, '0')}`; };

// estado de la consola segun lo que informa el robot
const joy = { detectado: null, plano: 0, ultMov: 0, limite: 0, repro: false };
let qPrev = null, conectadoAntes = false;

// grabacion: { puntos, t0, pausado } ; ultimo recorrido: { puntos, guardadoN }
let grab = null, ult = null;

// ---------------- escucha ----------------
function alAngulos(q) {
  if (qPrev && q.some((v, i) => Math.abs(v - qPrev[i]) > 0.05)) joy.ultMov = performance.now();
  qPrev = q.slice();
  if (!grab || grab.pausado) return;
  const p = kin.fk(q), pts = grab.puntos;
  if (pts.length && dist(p, pts[pts.length - 1]) < P().pasoMin) return;
  pts.push(red(p));
  dibujarLinea();
  if (pts.length >= P().maxPuntos) { detenerGrabacion(); aviso(`La grabación llegó a ${P().maxPuntos} puntos y se detuvo.`, true, 4000); }
}
function alEvento(tipo, arg) {
  if (tipo === 'INFO') {
    const i = arg.indexOf('joy');
    if (i >= 0) {
      joy.detectado = arg[i + 1] === '1';
      if (activo() && !joy.detectado) aviso('El robot no detecta el joystick: revisa el cableado.', false, 5000);
    }
    const k = arg.indexOf('plano');
    if (k >= 0) joy.plano = +arg[k + 1];
  } else if (tipo === 'PLANO') joy.plano = +arg[0];
  else if (tipo === 'JOG') joy.ultMov = performance.now();
  else if (tipo === 'LIMITE') joy.limite = performance.now();
  else if (tipo === 'REPRO') { joy.repro = true; if (grab) grab.pausado = true; }   // lo reproducido no se graba
  else if (tipo === 'FIN' && joy.repro) { joy.repro = false; if (grab) grab.pausado = false; }
}

// al entrar al modo o al conectar estando en el: joystick encendido y saber si el robot lo detecta
function prepararRobot() {
  if (!E.robot.conectado || !activo()) return;
  joy.detectado = null;
  tarea(async () => {
    await E.robot.comando('consola 1');
    await E.robot.comando('info');
  });
}

// ---------------- grabar ----------------
function empezarGrabacion() {
  if (grab || !E.robot.conectado) return;
  if (ult && ult.puntos.length > 1 && ult.guardadoN !== ult.puntos.length) aviso('El recorrido anterior no se guardó.', true, 3000);
  const q = E.robotQ;
  grab = { puntos: q ? [red(kin.fk(q))] : [], t0: performance.now(), pausado: joy.repro };
  ult = null;
  dibujarLinea();
  mostrar();
}
function detenerGrabacion() {
  if (!grab) return;
  const pts = simplificar3D(grab.puntos, P().tolSimplificar);
  grab = null;
  ult = pts.length ? { puntos: pts, guardadoN: 0 } : null;
  dibujarLinea();
  mostrar();
}
function guardarUltimo() {
  if (!ult || ult.puntos.length < 2) { aviso('Todavía no hay recorrido para guardar.', true); return; }
  const nombre = `Recorrido joystick ${hora()}`;
  const pts = ult.puntos.map(p => p.slice());
  cambio(() => { E.prog.trazos.push({ nombre, origen: 'joystick', puntos: pts }); });
  ult.guardadoN = ult.puntos.length;
  mostrar();
  aviso(`Guardado en Programa («${nombre}»). Para repetirlo exacto: modo Programa → ▶`, true, 5000);
}

// Douglas-Peucker en 3D: quita los puntos que estan a menos de tol de la recta entre sus vecinos
function simplificar3D(pts, tol) {
  if (pts.length < 3) return pts.map(p => p.slice());
  const dSeg = (p, a, b) => {
    const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2;
    const t = L2 > 1e-9 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1] + (p[2] - a[2]) * ab[2]) / L2)) : 0;
    return dist(p, [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t]);
  };
  const quedan = new Uint8Array(pts.length); quedan[0] = quedan[pts.length - 1] = 1;
  const pila = [[0, pts.length - 1]];
  while (pila.length) {
    const [i, j] = pila.pop();
    let m = -1, dm = 0;
    for (let k = i + 1; k < j; k++) { const d = dSeg(pts[k], pts[i], pts[j]); if (d > dm) { dm = d; m = k; } }
    if (m >= 0 && dm > tol) { quedan[m] = 1; pila.push([i, m], [m, j]); }
  }
  return pts.filter((_, k) => quedan[k]).map(p => p.slice());
}

// ---------------- vista 3D ----------------
let linea = null;
function dibujarLinea() {
  const esc = E.escena;
  const pts = grab ? grab.puntos : ult ? ult.puntos : [];
  if (!linea) {
    linea = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: COLOR_LINEA, transparent: true, opacity: 0.9 }));
    linea.frustumCulled = false;
  }
  esc.limpiarExtra(TAG_LINEA);
  if (!activo() || pts.length < 2) return;
  linea.geometry.dispose();
  linea.geometry = new THREE.BufferGeometry().setFromPoints(pts.map(p => new THREE.Vector3(...p)));
  esc.agregarExtra(linea, TAG_LINEA);
}
// en este modo no se ven los trazos del programa ni el cursor (como en Partícula libre)
function vistaModo(on) {
  const esc = E.escena;
  document.querySelector('#pestanas button[data-p="crear"] .tx').textContent = on ? 'Joystick' : 'Crear';
  esc.capaTray.visible = !on;
  esc.cursor.visible = !on;
  esc.tc.getHelper().visible = !on;
  esc.tc.enabled = !on;
  if (on) esc.mostrarFantasma(null);
  else actualizarCursor(esc.posCursor(), false);
}

// ---------------- panel ----------------
function mostrar() {
  const c = E.robot.conectado, ahora = performance.now();
  const lbl = $('lblJoyEstado');
  if (!c) { lbl.className = 'nota'; lbl.textContent = 'Conecta el robot para usar el joystick.'; }
  else if (joy.detectado === false) { lbl.className = 'nota mal'; lbl.textContent = '✗ El robot no detecta el joystick: revisa el cableado.'; }
  else {
    const mov = ahora - joy.limite < 800 ? 'borde de la zona segura' : joy.repro ? 'la consola está reproduciendo'
      : ahora - joy.ultMov < P().quietoMs ? 'moviendo' : 'quieto';
    lbl.className = 'nota';
    lbl.innerHTML = `<span class="punto ${joy.detectado ? 'ok' : ''}"></span>${joy.detectado === null ? 'comprobando el joystick…' : 'detectado'} · plano ${joy.plano ? 'vertical (subir/bajar)' : 'horizontal'} · ${mov}`;
  }
  $('btnJoyGrabar').disabled = !c || !!grab || joy.detectado === false;
  $('btnJoyDetener').disabled = !grab;
  const g = $('lblJoyGrab');
  g.className = 'nota' + (grab && !grab.pausado ? ' grabando' : '');
  g.textContent = !grab ? '' : grab.pausado ? `Pausado (la consola está reproduciendo) · ${grab.puntos.length} puntos`
    : `● Grabando · ${Math.round((ahora - grab.t0) / 1000)} s · ${grab.puntos.length} puntos`;
  const n = ult ? ult.puntos.length : 0, guardado = n > 1 && ult.guardadoN === n;
  $('joyUltimo').textContent = grab ? 'Grabando…' : !ult ? 'Todavía no hay recorrido.'
    : `robot · ${n} puntos · ${guardado ? 'guardado en Programa' : 'sin guardar'}`;
  $('btnJoyGuardar').disabled = !!grab || n < 2 || guardado;
}

function alCambiar(on) {
  vistaModo(on);
  if (on) { pestana('crear'); prepararRobot(); }
  else {
    if (grab) { detenerGrabacion(); aviso('Se detuvo la grabación del joystick.', true, 2500); }
    // un ajuste de servos cambiado en este modo se manda al salir (en el modo no se manda nada)
    if (E.ajustePendiente && E.robot.conectado) { E.ajustePendiente = false; tarea(enviarAjuste); }
  }
  dibujarLinea();
  mostrar();
}

// cambios de conexion: al desconectar se detiene la grabacion (al conectar estando en el modo, conexion.js
// llama a alConectar cuando termino lo que manda al conectar, para no cruzar comandos)
function vigilarConexion() {
  const c = E.robot.conectado;
  if (c !== conectadoAntes) {
    conectadoAntes = c;
    if (!c) { joy.detectado = null; joy.repro = false; if (grab) { detenerGrabacion(); aviso('Se desconectó el robot: la grabación se detuvo.', true, 3000); } }
  }
  if (activo()) mostrar();
}

export function iniciarJoystick() {
  E.oyentes.angulos.push(alAngulos);
  E.oyentes.evento.push(alEvento);
  $('btnJoyGrabar').addEventListener('click', empezarGrabacion);
  $('btnJoyDetener').addEventListener('click', detenerGrabacion);
  $('btnJoyGuardar').addEventListener('click', guardarUltimo);
  listaGuardados({ lista: 'listaJoyGuardados', cantidad: 'lblJoyGuardadosN', nota: 'notaJoyGuardados',
    es: tz => tz.origen === 'joystick' });
  modalAyuda('btnJoyAyuda', 'modalJoyAyuda', 'btnJoyAyudaCerrar');
  setInterval(vigilarConexion, 300);
  registrarModo('joystick', {
    nombre: 'Joystick', icono: ICONO, orden: 3,
    soloEscucha: true,               // ui/conexion.js apaga ▶, Home, Soltar, la consola y el Registro
    ejecutar: () => {},              // ▶ apagado en este modo
    simulacion: () => null,          // sin robot no hay joystick: «▶ Simular» no aplica (se oculta)
    alCambiar,
    alConectar: prepararRobot,
  });
  mostrar();
}
