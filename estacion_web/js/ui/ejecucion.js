// Ejecucion en el robot (barra superior): boton unico ▶/⏸ (ejecutar, reanudar o frenar suave), PARO,
// Home y Soltar. Frenar suave (o PARO) cancela el programa y el robot queda quieto donde freno; la web
// recuerda por donde iba y el boton ▶ ofrece seguir desde ahi en vez de volver al primer punto.
import * as kin from '../nucleo/kin.js';
import { CONFIG } from '../config.js';
import { E } from './estado.js';
import { $, fmt1, aviso } from './util.js';
import { tarea, actualizarConexion } from './conexion.js';
import { pausa } from './simulacion.js';
import { registrarModo, cambiarModo, modoActivo } from './modos.js';

// icono del modo Programa en el selector de la barra (trazo con puntos)
const ICONO_PROGRAMA = '<svg viewBox="0 0 24 24"><path d="M4 17l5-7 5 4 6-8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="4" cy="17" r="1.6" fill="currentColor"/><circle cx="20" cy="6" r="1.6" fill="currentColor"/></svg>';

// ---------------- reanudar ----------------
export const firmaProg = () => JSON.stringify(E.prog.trazos.map(t => t.puntos));
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
function distSegmento(p, a, b) {
  const ab = [0, 1, 2].map(j => b[j] - a[j]), L2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2;
  const t = L2 > 1e-9 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1] + (p[2] - a[2]) * ab[2]) / L2)) : 0;
  return dist(p, [0, 1, 2].map(j => a[j] + ab[j] * t));
}

// a partir de la marca y de la postura del robot, el punto desde donde seguir
function calcularReanudar(m) {
  const prog = E.prog, tz = prog.trazos[m.trazo];
  let r = { trazo: m.trazo, punto: m.modo === 'ir' ? 0 : m.punto };
  if (tz && m.modo === 'tray' && E.robotQ) {
    // trazo continuo: el robot freno sobre la recta entre dos puntos. Se busca el tramo mas cercano,
    // solo entre los que pudo haber recorrido (no mas alla de los puntos que ya se le mandaron).
    // Ante un empate (cerca de un vertice) gana el tramo siguiente.
    const p = kin.fk(E.robotQ);
    const hasta = Math.min(tz.puntos.length - 1, m.base + Math.max(m.enviados, 1) - 1);
    let mejor = Infinity;
    for (let s = m.base; s <= hasta; s++) {
      const d = distSegmento(p, tz.puntos[s - 1], tz.puntos[s]);
      if (d <= mejor + CONFIG.reanudar.empateTramo) { mejor = Math.min(mejor, d); r.punto = s; }
    }
  }
  // al final de un trazo se pasa al inicio del siguiente
  while (prog.trazos[r.trazo] && r.punto >= prog.trazos[r.trazo].puntos.length) r = { trazo: r.trazo + 1, punto: 0 };
  return { ...r, firma: firmaProg() };
}
// Un reanudar puede venir de otro modulo (por ejemplo la particula libre): entonces trae su propio
// texto(), dialogo() y seguir(); el ▶, el punto amarillo y las reglas que lo borran (Home, Soltar,
// desconectar) son los mismos.
export function textoReanudar(r) {
  if (r.texto) return r.texto();
  const prog = E.prog;
  if (r.trazo >= prog.trazos.length) return 'Frenado volviendo a home · ▶ para terminar';
  const tz = prog.trazos[r.trazo];
  return r.punto === 0
    ? `Frenado antes del trazo ${r.trazo + 1}/${prog.trazos.length} · ▶ para reanudar`
    : `Frenado en el trazo ${r.trazo + 1}/${prog.trazos.length}, cerca del punto ${r.punto + 1} de ${tz.puntos.length} · ▶ para reanudar`;
}

// ---------------- pausa entre puntos ----------------
const esperar = ms => new Promise(r => setTimeout(r, ms));
// Paro o Frenar durante una pausa: el robot esta quieto y no se entera, asi que lo corta la web
async function esperarPausa(ms) {
  for (const t0 = Date.now(); Date.now() - t0 < ms;) {
    if (E.detenerPrograma) throw new Error('Programa frenado.');
    await esperar(50);
  }
  if (E.detenerPrograma) throw new Error('Programa frenado.');
}

// ---------------- ejecutar el programa ----------------
async function ejecutar(desde = { trazo: 0, punto: 0 }) {
  const prog = E.prog, robot = E.robot;
  if (!prog.trazos.length) throw new Error('El programa está vacío.');
  const deCero = desde.trazo === 0 && desde.punto === 0;
  if (deCero && E.sim?.problemas.length && !confirm('La simulación encontró problemas. El robot se detendrá donde no alcance. ¿Ejecutar igual?')) return;
  E.detenerPrograma = false;
  E.reanudar = null;
  E.marca = null;
  try {
    await robot.comando('vel ' + $('vel').value);
    if (deCero) E.escena.limpiarEstelas();
    const n = prog.trazos.length;
    const total = prog.trazos.reduce((s, t) => s + t.puntos.length, 0);
    let hechos = prog.trazos.slice(0, desde.trazo).reduce((s, t) => s + t.puntos.length, 0) + desde.punto;
    const barra = () => { $('barraProg').style.width = (100 * hechos / total) + '%'; };
    barra();
    for (let i = desde.trazo; i < n; i++) {
      const tz = prog.trazos[i];
      if (!tz.puntos.length) continue;
      let j0 = i === desde.trazo ? desde.punto : 0;
      if (j0 === 0) {
        E.marca = { trazo: i, punto: 0, modo: 'ir' };
        $('lblProg').textContent = `Trazo ${i + 1}/${n}: yendo al inicio…`;
        await robot.comando(`ir ${tz.puntos[0].map(fmt1).join(' ')}`);
        hechos++; barra();
        j0 = 1;
      } else {
        // se retoma a mitad del trazo: el robot sigue en linea recta desde donde esta. Si quedo lejos
        // del tramo (se movio despues de frenar), vuelve primero al ultimo punto dibujado, sin dibujar.
        const aqui = E.robotQ && kin.fk(E.robotQ);
        if (!aqui || distSegmento(aqui, tz.puntos[j0 - 1], tz.puntos[j0]) > CONFIG.reanudar.distMaxTramo) {
          E.marca = { trazo: i, punto: j0, modo: 'fijo' };
          $('lblProg').textContent = `Trazo ${i + 1}/${n}: volviendo al trazo…`;
          await robot.comando(`ir ${tz.puntos[j0 - 1].map(fmt1).join(' ')}`);
        }
      }
      if (j0 >= tz.puntos.length) continue;
      const pausaMs = E.ajuste.pausa * 1000;
      if (pausaMs > 0) {
        // punto a punto: un 'tray' por tramo (el robot frena del todo al final de cada uno), y espera
        if (j0 === 1) await esperarPausa(pausaMs);
        for (let j = j0; j < tz.puntos.length; j++) {
          E.marca = { trazo: i, punto: j, modo: 'fijo' };
          $('lblProg').textContent = `Trazo ${i + 1}/${n}: punto ${j + 1} de ${tz.puntos.length}…`;
          await robot.tray([tz.puntos[j]]);
          hechos++; barra();
          E.marca = { trazo: i, punto: j + 1, modo: 'fijo' };
          $('lblProg').textContent = `Trazo ${i + 1}/${n}: en el punto ${j + 1}, esperando…`;
          await esperarPausa(pausaMs);
        }
      } else {
        const marca = E.marca = { trazo: i, punto: j0, modo: 'tray', base: j0, enviados: 0 };
        $('lblProg').textContent = `Trazo ${i + 1}/${n}: trazando…`;
        const h0 = hechos;
        await robot.tray(tz.puntos.slice(j0), (k) => { marca.enviados = k; hechos = h0 + k; barra(); });
        hechos = h0 + tz.puntos.length - j0; barra();
      }
    }
    E.marca = { trazo: n, punto: 0, modo: 'home' };
    $('lblProg').textContent = 'Volviendo a home…';
    await robot.comando('home');
    E.marca = null;
    aviso('Programa terminado.', true);
  } catch (err) {
    // frenado a pedido (Frenar suave o PARO): se puede reanudar. Si fallo por otra cosa (un punto que
    // no alcanza), reanudar volveria a fallar en el mismo lugar.
    if (E.detenerPrograma && E.marca && robot.conectado) E.reanudar = calcularReanudar(E.marca);
    E.marca = null;
    throw err;
  }
}

// dialogo al pulsar Ejecutar despues de frenar: 'reanudar' | 'inicio' | null (cancelar)
function preguntarReanudar(r) {
  const prog = E.prog;
  return new Promise(ok => {
    $('txtReanudar').textContent = r.dialogo ? r.dialogo() : r.trazo >= prog.trazos.length
      ? 'Se frenó cuando volvía a home. «Reanudar» solo lo lleva a home.'
      : r.punto === 0
        ? `Se frenó antes de empezar el trazo ${r.trazo + 1} («${prog.trazos[r.trazo].nombre}»). «Reanudar» sigue desde su primer punto.`
        : `Se frenó en el trazo ${r.trazo + 1} («${prog.trazos[r.trazo].nombre}»), cerca del punto ${r.punto + 1} de ${prog.trazos[r.trazo].puntos.length}. «Reanudar» sigue en línea recta desde donde está el brazo.`;
    $('btnReaInicio').textContent = E.modo === 'programa' ? 'Desde el inicio' : `Empezar ${modoActivo()?.nombre.toLowerCase() || ''} de cero`;
    const m = $('modalReanudar');
    const fin = v => { m.hidden = true; ok(v); };
    $('btnReaSeguir').onclick = () => fin('reanudar');
    $('btnReaInicio').onclick = () => fin('inicio');
    $('btnReaCancelar').onclick = () => fin(null);
    m.hidden = false;
    $('btnReaSeguir').focus();
  });
}

// ---------------- frenar, paro, home, soltar ----------------
function frenarSuave() { E.detenerPrograma = true; E.robot.frenar(); }

// mandar el brazo a home (o soltarlo) descarta lo frenado: el proximo Ejecutar empieza de cero, desde home
export function olvidarFrenado() { E.reanudar = null; if (!E.ocupado) $('lblProg').textContent = ''; actualizarConexion(); }

export async function paro() {
  E.detenerPrograma = true;
  pausa();
  if (E.robot.conectado) { await E.robot.parar(); aviso('PARO enviado.'); }
}

export function iniciarEjecucion() {
  const robot = E.robot;
  registrarModo('programa', { nombre: 'Programa', icono: ICONO_PROGRAMA, orden: 1 });
  // lo que hace ▶ desde cero en el modo activo: el programa, o la accion del modo registrado
  const empezar = () => {
    const m = modoActivo();
    if (m?.ejecutar) { m.ejecutar(); return; }
    tarea(() => ejecutar({ trazo: 0, punto: 0 }));
  };
  $('btnEjecutar').onclick = async () => {
    if (E.ocupado) { frenarSuave(); return; }   // mientras trabaja, el mismo boton frena
    if (!robot.conectado) { modoActivo()?.ejecutar?.(); return; }   // sin robot solo llega aqui un modo con vista previa
    if (E.reanudar && !E.reanudar.seguir && E.reanudar.firma !== firmaProg()) E.reanudar = null;   // el programa cambio: no se puede seguir
    if (E.reanudar) {
      const r = await preguntarReanudar(E.reanudar);
      if (!r) return;
      if (r === 'reanudar') {
        // se reanuda lo que se freno, en su modo (programa o el modo que lo dejo frenado)
        cambiarModo(E.reanudar.modo || 'programa');
        if (E.reanudar.seguir) { const seguir = E.reanudar.seguir; tarea(seguir); return; }   // reanudar externo
        const desde = E.reanudar;
        tarea(() => ejecutar(desde));
        return;
      }
      E.reanudar = null;   // «Desde el inicio»: empieza de cero en el modo activo
    }
    empezar();
  };
  $('btnHome').onclick = () => { if (E.ocupado) return; olvidarFrenado(); tarea(() => robot.comando('home')); };
  $('btnSoltar').onclick = () => { if (confirm('Los servos quedan sin fuerza y el brazo puede caer: sostenlo. ¿Seguir?')) { olvidarFrenado(); tarea(() => robot.comando('soltar')); } };
  $('btnParo').onclick = paro;
}
