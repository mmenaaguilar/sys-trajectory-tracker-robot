// Modo «Partícula libre». Modulo independiente: se registra como modo en el selector de la barra
// superior (ui/modos.js) y usa el enganche generico de reanudar (E.reanudar con seguir()); no cambia nada
// de lo demas. Con robot se maneja con la barra de arriba: ▶ inicia, ⏸ frena, ▶ reanuda, ■ PARO.
// Sin robot: «▶ Simular» (abajo) reproduce una particula simulada con el simulador del firmware.
// Sus ajustes estan en la pestaña Crear (seccion #secParticula, visible solo en este modo).
// Para quitarlo: borrar este archivo, nucleo/particula.js, robot/tray-vivo.js, su bloque en index.html,
// CONFIG.particula y sus dos lineas en app.js.
//
// Con robot: la punta deambula en vivo; cada punto se genera cuando el Arduino lo pide (tray en vivo).
//   - Si «Guardar el recorrido» esta marcado, el recorrido se va guardando como un trazo de Programa.
//   - Frenar (⏸ de la barra) o PARO: el trazo se recorta a lo que el brazo recorrio de verdad
//     y el ▶ de la barra ofrece reanudar: sigue deambulando desde donde quedo y agrega al mismo trazo.
//   - Duracion cumplida: termina; no queda nada para reanudar.
// Simulacion (sin robot): una particula de prueba (duracion del panel, o 30 s si es 0) recorrida por el
// simulador del firmware; la reproduce «▶ Simular». Se regenera al cambiar zona, duracion o velocidad, o con
// «Nueva simulación», y se puede guardar como trazo.
import * as THREE from 'three';
import * as kin from '../nucleo/kin.js';
import { crearParticula, siguiente, enZona } from '../nucleo/particula.js';
import { simularPrograma } from '../nucleo/simulador.js';
import { trayVivo } from '../robot/tray-vivo.js';
import { CONFIG } from '../config.js';
import { E } from './estado.js';
import { $, fmt1, aviso } from './util.js';
import { tarea, actualizarConexion } from './conexion.js';
import { cambio, despuesDeCambio } from './programa.js';
import { registrarModo } from './modos.js';
import { pestana } from './pestanas.js';
import { refrescarReproductor, pausa } from './simulacion.js';

// ===== PARAMETROS DE ESTE ARCHIVO =====
const TAG_ZONA = 'particulaZona';   // capa de la escena 3D
const COLOR_ZONA = 0xb48cff;
// icono del modo en el selector de la barra: un camino al azar con puntos
const ICONO = '<svg viewBox="0 0 24 24"><path d="M5 15c2-6 5 2 7-3s4-5 7-2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="19" cy="10" r="1.8" fill="currentColor"/><circle cx="6" cy="19.5" r="1" fill="currentColor"/><circle cx="10.5" cy="4.5" r="1" fill="currentColor"/><circle cx="17" cy="18" r="1" fill="currentColor"/></svg>';
const MARGEN_INICIO = 0.8;   // si la punta esta mas afuera que esto (enZona), primero va al centro
const MAX_GRABAR = 3000;     // puntos: mas alla deja de agregar al trazo (la particula sigue)
const CADA_GRABAR = 4;       // el trazo se actualiza cada 4 cuadros de 250 ms (1 s)
const MISMO = 0.5;           // mm: dos puntos mas cerca que esto son el mismo

let corriendo = false, detener = false, t0 = 0, nPuntos = 0, reloj = null, durRun = 0;
let ses = null;      // particula frenada que se puede reanudar: { zona, st, tz, x, restante }
let simPart = null, ptsSim = null;   // simulacion de la particula (sin robot) y sus puntos

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const red = p => p.map(v => Math.round(v * 10) / 10);
// distancia de p al segmento a-b y el punto del segmento mas cercano
function proyectar(p, a, b) {
  const ab = [0, 1, 2].map(j => b[j] - a[j]), L2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2;
  const t = L2 > 1e-9 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1] + (p[2] - a[2]) * ab[2]) / L2)) : 0;
  const c = [0, 1, 2].map(j => a[j] + ab[j] * t);
  return { d: dist(p, c), c };
}
const nombreNuevo = () => { const h = new Date(); return `Partícula ${String(h.getHours()).padStart(2, '0')}:${String(h.getMinutes()).padStart(2, '0')}`; };
// frenada pedida: el ⏸ de la barra o PARO (E.detenerPrograma, ui/ejecucion.js)
const frenada = () => detener || E.detenerPrograma;

function leerZona() {
  return {
    centro: ['partCx', 'partCy', 'partCz'].map(id => +$(id).value),
    semiejes: ['partEx', 'partEy', 'partEz'].map(id => Math.max(1, +$(id).value)),
  };
}

// ---------------- dibujo en la vista 3D ----------------
function mostrarZona() {
  E.escena.limpiarExtra(TAG_ZONA);
  if (E.modo !== 'particula' || !$('chkPartZona').checked || !$('p-crear').classList.contains('activa')) return;
  const z = leerZona();
  const m = new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.SphereGeometry(1, 20, 10)),
    new THREE.LineBasicMaterial({ color: COLOR_ZONA, transparent: true, opacity: 0.35 }));
  m.scale.set(...z.semiejes);
  m.position.set(...z.centro);
  E.escena.agregarExtra(m, TAG_ZONA);
}

// ---------------- simulacion (sin robot): la reproduce «▶ Simular» ----------------
let tSim = 0;
function generarSimulacion() {
  clearTimeout(tSim);
  const zona = leerZona();
  const r = kin.ikCentrado(...zona.centro);
  simPart = null; ptsSim = null;
  if (r) {
    const vel = +$('vel').value, dur = +$('partDur').value || CONFIG.particula.previaSeg;
    const st = crearParticula({ zona, velMm: vel, p0: zona.centro, q0: r.q });
    const pts = [zona.centro.slice()];
    const n = Math.ceil(dur * vel / st.paso);
    for (let i = 0; i < n; i++) { const p = siguiente(st); if (!p) break; pts.push(p); }
    ptsSim = pts;
    // el simulador del firmware: sale de home, va al centro (ir), deambula (tray) y vuelve a home
    simPart = simularPrograma([{ puntos: pts }], [0, 0, 0, 0], { velMm: vel });
    $('btnPartGuardarSim').disabled = false;
    if (!corriendo) estado(`Simulación lista: ${dur} s a ${vel} mm/s, ${pts.length - 1} puntos. «▶ Simular» (abajo) la reproduce; con el robot conectado, ▶ (arriba) deambula en vivo.`);
  } else {
    $('btnPartGuardarSim').disabled = true;
    estado('El centro de la zona está fuera del alcance del brazo.');
  }
  if (E.modo === 'particula') refrescarReproductor();
}
// cambios en zona, duracion o velocidad: se regenera (con una pausa corta, mientras se escribe)
function regenerarLuego() { if (E.modo !== 'particula') return; clearTimeout(tSim); tSim = setTimeout(generarSimulacion, 300); }
function guardarSimulacion() {
  if (!ptsSim) return;
  const pts = ptsSim.map(red);
  cambio(() => { E.prog.trazos.push({ nombre: nombreNuevo() + ' (simulación)', puntos: pts }); E.sel = { trazo: E.prog.trazos.length - 1, punto: -1 }; });
  aviso('Simulación guardada como trazo en Programa.', true, 2500);
}

function estado(txt) { $('lblPart').textContent = txt; }
function mostrarProgreso() {
  const s = (performance.now() - t0) / 1000, dur = durRun;
  const cola = dur > 0 && s >= dur;   // ya no se generan puntos: el robot recorre los que tiene
  const txt = cola ? `Partícula libre · tiempo cumplido · ${nPuntos} puntos · terminando los últimos…`
    : `Partícula libre · ${s.toFixed(0)} s${dur > 0 ? ' de ' + dur.toFixed(0) : ''} · ${nPuntos} puntos`;
  estado(frenada() ? txt + ' · deteniendo…' : txt);
  $('lblProg').textContent = txt;
  $('barraProg').style.width = (dur > 0 ? Math.min(100, 100 * s / dur) : 100) + '%';
}

// ---------------- en vivo con el robot ----------------
async function enVivo(zona, reanudando = false) {
  const robot = E.robot, vel = +$('vel').value;
  corriendo = true; detener = false; nPuntos = 0;
  E.detenerPrograma = false;
  const previo = reanudando ? ses : null;
  ses = null;
  E.reanudar = null;
  let seq = [], tz = null, base = 0, st, ticks = 0;
  const grabar = $('chkPartGrabar').checked;

  // pasa al trazo los puntos mandados que todavia no estan (cada ~1 s)
  const volcar = () => {
    if (!tz) return;
    if (!E.prog.trazos.includes(tz)) { tz = null; return; }   // lo borraron o deshicieron: deja de grabar
    const faltan = seq.slice(tz.puntos.length - base);
    if (!faltan.length) return;
    if (tz.puntos.length + faltan.length > MAX_GRABAR) { aviso(`El trazo llegó a ${MAX_GRABAR} puntos: se deja de grabar (la partícula sigue).`, true); tz = null; return; }
    tz.puntos.push(...faltan);
    despuesDeCambio();
  };
  // al frenar: el robot descarta lo que tenia en cola. Se busca donde quedo (tramo mas cercano a la
  // ultima postura @, entre los puntos mandados) y el trazo se corta ahi, con el punto exacto.
  const recortar = () => {
    let x = seq[seq.length - 1], s = seq.length;
    if (E.robotQ && seq.length > 1) {
      const R = kin.fk(E.robotQ);
      let mejor = Infinity;
      for (let i = 1; i < seq.length; i++) {
        const { d, c } = proyectar(R, seq[i - 1], seq[i]);
        if (d <= mejor + CONFIG.reanudar.empateTramo) { mejor = Math.min(mejor, d); s = i; x = c; }
      }
    }
    x = red(x);
    const hecho = seq.slice(0, s);
    if (dist(x, hecho[hecho.length - 1]) >= MISMO) hecho.push(x);
    seq = hecho;
    if (tz && E.prog.trazos.includes(tz)) { tz.puntos = tz.puntos.slice(0, base).concat(hecho); despuesDeCambio(); }
    return hecho[hecho.length - 1];
  };
  const quedaReanudable = (x, st, restante) => {
    ses = { zona, st, tz: tz && E.prog.trazos.includes(tz) ? tz : null, x, restante };
    const s = ses;
    E.reanudar = {
      tipo: 'particula', modo: 'particula',
      seguir: () => enVivo(s.zona, true),
      texto: () => 'Partícula libre frenada · ▶ para reanudar',
      dialogo: () => `Se frenó la partícula libre${s.tz ? ` (trazo «${s.tz.nombre}», ${s.tz.puntos.length} puntos)` : ''}. «Reanudar» sigue deambulando desde donde está el brazo${s.tz ? ' y agrega al mismo trazo' : ''}.`,
    };
  };

  try {
    await robot.comando('vel ' + vel);
    pausa();
    let p0, q0, restante;
    if (previo) {
      // reanudar: desde donde quedo; si el brazo se movio (joystick...), primero vuelve ahi sin dibujar
      zona = previo.zona; st = previo.st; restante = previo.restante;
      const aqui = E.robotQ && kin.fk(E.robotQ);
      if (!aqui || dist(aqui, previo.x) > CONFIG.reanudar.distMaxTramo) {
        estado('Volviendo a donde se frenó…'); $('lblProg').textContent = 'Partícula libre: volviendo a donde se frenó…';
        await robot.comando(`ir ${previo.x.map(fmt1).join(' ')}`);
        p0 = previo.x.slice(); q0 = kin.ikCentrado(...p0).q;
      } else { p0 = red(aqui); q0 = E.robotQ; }
      Object.assign(st, { p: p0.slice(), q: q0.slice(), phi: kin.phiDe(q0), intentos: 0 });   // sigue con la misma direccion
      // sigue en el mismo trazo si todavia existe y termina donde se freno
      if (grabar && previo.tz && E.prog.trazos.includes(previo.tz) && dist(previo.tz.puntos[previo.tz.puntos.length - 1], previo.x) < MISMO) {
        tz = previo.tz;
        if (dist(p0, previo.x) >= MISMO) tz.puntos.push(p0.slice());
      }
    } else {
      E.escena.limpiarEstelas();
      // arranca desde donde esta la punta si ya esta en la zona; si no, primero va al centro (sin dibujar)
      const aqui = E.robotQ && kin.fk(E.robotQ);
      if (aqui && enZona(aqui, zona) <= MARGEN_INICIO) { p0 = red(aqui); q0 = E.robotQ; }
      else {
        estado('Yendo al centro de la zona…'); $('lblProg').textContent = 'Partícula libre: yendo al centro…';
        await robot.comando(`ir ${zona.centro.map(fmt1).join(' ')}`);
        p0 = zona.centro.slice(); q0 = kin.ikCentrado(...zona.centro).q;
      }
      st = crearParticula({ zona, velMm: vel, p0, q0 });
      restante = +$('partDur').value;
    }
    if (frenada()) { estado('Frenada antes de empezar.'); return; }
    if (grabar && !tz) {   // trazo nuevo (un solo paso de historial: Deshacer lo borra entero)
      const nombre = nombreNuevo();
      cambio(() => { E.prog.trazos.push({ nombre, puntos: [p0.slice()] }); });
      tz = E.prog.trazos[E.prog.trazos.length - 1];
    }
    base = tz ? tz.puntos.length - 1 : 0;   // indice de p0 en el trazo
    seq = [p0.slice()];

    durRun = restante;
    t0 = performance.now();
    reloj = setInterval(() => { mostrarProgreso(); if (++ticks % CADA_GRABAR === 0) volcar(); }, 250);
    const r = await trayVivo(robot, {
      siguiente: () => siguiente(st),
      debeTerminar: () => frenada() || (durRun > 0 && (performance.now() - t0) / 1000 >= durRun),
      onPunto: (p, n) => { nPuntos = n; seq.push(p); },
    });
    const s = (performance.now() - t0) / 1000;
    if (r.fin === 'ok') {   // duracion cumplida (o se atasco): recorrio todo lo mandado
      volcar();
      estado(`Terminada: ${s.toFixed(0)} s, ${r.puntos} puntos${tz ? ` · guardada en «${tz.nombre}»` : ''}.`);
      aviso('Partícula libre terminada.', true);
    } else if (r.fin === 'frenado') {
      const x = recortar();
      quedaReanudable(x, st, durRun > 0 ? Math.max(1, durRun - s) : 0);
      estado(`Frenada: ${s.toFixed(0)} s${tz ? ` · «${tz.nombre}» con ${tz.puntos.length} puntos` : ''}. ▶ (arriba) para reanudar.`);
      aviso('Partícula libre frenada: ▶ para reanudar.', true);
    } else {
      recortar();
      estado(`El robot no alcanzó un punto y paró (${s.toFixed(0)} s, ${r.puntos} puntos).`);
      aviso('Partícula libre: el robot no alcanzó un punto y paró.');
    }
  } catch (err) {
    // PARO: el robot responde #FIN paro y #ERR; no es una falla: se recorta y se puede reanudar
    if (err.lineas?.some(l => l === '#FIN paro') && st) {
      const s = (performance.now() - t0) / 1000;
      const x = recortar();
      quedaReanudable(x, st, durRun > 0 ? Math.max(1, durRun - s) : 0);
      estado(`Detenida con PARO${tz ? ` · «${tz.nombre}» con ${tz.puntos.length} puntos` : ''}. ▶ (arriba) para reanudar.`);
      return;
    }
    if (frenada() && !st) { estado('Frenada antes de empezar.'); return; }   // ⏸ mientras iba a la zona
    estado('Detenida: ' + err.message);
    throw err;   // tarea() lo muestra
  } finally {
    clearInterval(reloj); reloj = null; corriendo = false;
  }
}

// ▶ de la barra en este modo (desde cero): solo con el robot conectado
function iniciar() {
  if (E.ocupado) return;
  const zona = leerZona();
  if (!kin.ikCentrado(...zona.centro)) { aviso('El centro de la zona está fuera del alcance del brazo.'); return; }
  if (!E.robot.conectado) return;   // sin robot se prueba con «▶ Simular» (abajo)
  tarea(() => enVivo(zona));
}

export function iniciarParticula() {
  const P = CONFIG.particula;
  ['partCx', 'partCy', 'partCz'].forEach((id, i) => { $(id).value = P.centro[i]; });
  ['partEx', 'partEy', 'partEz'].forEach((id, i) => { $(id).value = P.semiejes[i]; });
  $('partDur').value = P.duracion;
  ['partCx', 'partCy', 'partCz', 'partEx', 'partEy', 'partEz'].forEach(id => $(id).addEventListener('input', mostrarZona));
  $('chkPartZona').addEventListener('change', mostrarZona);
  $('btnPartGuardarSim').addEventListener('click', guardarSimulacion);
  $('btnPartGuardarSim').disabled = true;
  $('btnPartNuevaSim').addEventListener('click', generarSimulacion);
  ['partCx', 'partCy', 'partCz', 'partEx', 'partEy', 'partEz', 'partDur', 'vel'].forEach(id => $(id).addEventListener('input', regenerarLuego));
  // la zona se ve solo con la pestaña Crear abierta (se observa la pestaña, sin tocar pestanas.js)
  new MutationObserver(mostrarZona).observe($('p-crear'), { attributes: true, attributeFilter: ['class'] });
  registrarModo('particula', {
    nombre: 'Partícula libre', icono: ICONO, orden: 2, ejecutar: iniciar,
    simulacion: () => simPart,   // lo que reproduce «▶ Simular» en este modo
    // al entrar al modo se abren sus ajustes (Crear) y se prepara la simulacion; la zona solo se ve en este modo
    alCambiar: on => { if (on) { pestana('crear'); if (!simPart) generarSimulacion(); } mostrarZona(); },
  });
  estado('Sin robot: «▶ Simular» (abajo) reproduce una partícula simulada. Con el robot conectado: ▶ (arriba) deambula en vivo.');
}
