// Pestaña Configuración: velocidad y pausa (Movimiento), vibracion y compensacion (Ajuste de los
// servos), consola fisica (puntos guardados en la EEPROM del robot) y largo de la punta (L3).
// Los rangos y valores iniciales de los deslizadores salen de config.js.
import * as THREE from 'three';
import * as kin from '../nucleo/kin.js';
import { CONFIG } from '../config.js';
import { E } from './estado.js';
import { $, fmt1, aviso, log } from './util.js';
import { tarea } from './conexion.js';
import { validar } from './simulacion.js';
import { agregarTrazos } from './crear-ui.js';

const AJUSTE_DEF = { vib: CONFIG.servos.vibDefecto, comp: CONFIG.servos.compDefecto };

// rango, paso y valor inicial de un deslizador (antes estaban escritos en index.html)
function rango(id, min, max, paso, valor) {
  const r = $(id);
  r.min = min; r.max = max; if (paso != null) r.step = paso; r.value = valor;
}

// ---------------- ajuste de los servos y pausa ----------------
export function mostrarAjuste() {
  const a = E.ajuste;
  $('rngVib').value = a.vib; $('lblVib').textContent = (+a.vib).toFixed(1);
  $('rngComp').value = a.comp; $('lblComp').textContent = a.comp;
  $('rngPausa').value = a.pausa; $('lblPausa').textContent = textoPausa(a.pausa);
}
function textoPausa(s) { return +s > 0 ? +s + ' s' : 'no'; }
export function guardarAjuste() { localStorage.setItem(CONFIG.guardado.ajuste, JSON.stringify(E.ajuste)); }
export async function enviarAjuste() {
  const robot = E.robot;
  if (!robot.conectado) return;
  try {
    await robot.comando('vib ' + E.ajuste.vib, CONFIG.serie.esperaAjuste);
    await robot.comando('comp ' + E.ajuste.comp, CONFIG.serie.esperaAjuste);
  } catch (err) { log('No se pudo mandar el ajuste: ' + err.message, 'err'); }
}
// mientras ejecuta no se manda nada (cualquier texto frena el robot): se manda al terminar
function cambiarAjuste(nuevo) {
  Object.assign(E.ajuste, nuevo);
  mostrarAjuste();
  guardarAjuste();
  if (E.modos[E.modo]?.soloEscucha) { E.ajustePendiente = true; aviso('Se aplica al robot al salir de este modo.', true, 2500); }
  else if (E.robot.conectado && !E.ocupado) tarea(enviarAjuste);
  else if (E.ocupado) aviso('Se aplica al robot cuando termine o al reconectar.', true, 2500);
}

// ---------------- largo de la punta ----------------
export function cambiarL3(v) {
  kin.setL3(v);
  E.escena.actualizarPunta();
  validar();
}

// ---------------- consola fisica (EEPROM del robot) ----------------
export function renderConsola() {
  const pts0 = E.consolaPuntos, escena = E.escena;
  const n = pts0.length;
  $('listaConsola').innerHTML = n ? `${n} punto(s): ` + pts0.map((p, i) => `<span title="${p ? p.join(', ') : ''}">${i + 1}</span>`).join(' · ') : 'Sin puntos guardados.';
  escena.limpiarExtra('consola');
  const pts = pts0.filter(Boolean);
  if (pts.length) {
    const g = new THREE.BufferGeometry().setFromPoints(pts.map(p => new THREE.Vector3(...p)));
    escena.agregarExtra(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xff9a3c, size: 9, sizeAttenuation: false })), 'consola');
    if (pts.length > 1) {
      const g2 = new THREE.BufferGeometry().setFromPoints([...pts, pts[0]].map(p => new THREE.Vector3(...p)));
      escena.agregarExtra(new THREE.Line(g2, new THREE.LineDashedMaterial({ color: 0xff9a3c, dashSize: 3, gapSize: 3 })).computeLineDistances(), 'consola');
    }
  }
}

export function iniciarConfiguracion() {
  const robot = E.robot, M = CONFIG.movimiento, S = CONFIG.servos;
  // rangos y valores iniciales desde config.js
  rango('vel', M.velMin, M.velMax, null, M.velDefecto); $('lblVel').textContent = M.velDefecto;
  rango('rngPausa', 0, M.pausaMax, M.pausaPaso, M.pausaDefecto);
  rango('rngVib', 0, S.vibMax, S.vibPaso, S.vibDefecto);
  rango('rngComp', 0, S.compMax, S.compPaso, S.compDefecto);
  $('btnAjusteDef').textContent = `Valores probados (${S.vibDefecto} y ${S.compDefecto})`;
  $('l3').value = kin.K.L3;

  // ajuste guardado en el navegador
  try { Object.assign(E.ajuste, JSON.parse(localStorage.getItem(CONFIG.guardado.ajuste)) || {}); } catch {}
  $('rngPausa').oninput = () => { $('lblPausa').textContent = textoPausa($('rngPausa').value); };
  $('rngPausa').onchange = () => { E.ajuste.pausa = +$('rngPausa').value; guardarAjuste(); };
  $('rngVib').oninput = () => { $('lblVib').textContent = (+$('rngVib').value).toFixed(1); };
  $('rngComp').oninput = () => { $('lblComp').textContent = $('rngComp').value; };
  $('rngVib').onchange = () => cambiarAjuste({ vib: +$('rngVib').value });
  $('rngComp').onchange = () => cambiarAjuste({ comp: +$('rngComp').value });
  $('btnAjusteDef').onclick = () => cambiarAjuste({ ...AJUSTE_DEF });
  mostrarAjuste();

  $('l3').onchange = () => cambiarL3(+$('l3').value);

  // consola fisica
  $('btnLeerConsola').onclick = () => tarea(() => robot.comando('prog'));
  $('btnConsolaATrazo').onclick = () => {
    const pts = E.consolaPuntos.filter(Boolean);
    if (pts.length < 2) { aviso('La consola tiene menos de 2 puntos.'); return; }
    agregarTrazos([[...pts, pts[0]]], 'Enseñado con la consola');
  };
  $('btnTrazoAConsola').onclick = () => tarea(async () => {
    const tz = E.prog.trazos[E.sel.trazo];
    if (!tz) throw new Error('Selecciona un trazo en la pestaña Programa.');
    let pts = tz.puntos.slice();
    const d0 = pts.length > 1 ? Math.hypot(...[0, 1, 2].map(j => pts[0][j] - pts[pts.length - 1][j])) : 1;
    if (d0 < 0.5) pts.pop();   // la consola ya cierra la vuelta sola
    if (pts.length > 100) { const k = Math.ceil(pts.length / 100); pts = pts.filter((_, i) => i % k === 0); }
    if (!confirm(`Se reemplazan los puntos guardados en el robot por ${pts.length} puntos del trazo «${tz.nombre}». ¿Seguir?`)) return;
    await robot.comando('borrar');
    E.consolaPuntos = [];
    for (let i = 0; i < pts.length; i++) {
      $('lblProg').textContent = `Guardando punto ${i + 1}/${pts.length}…`;
      await robot.comando(`agregar ${pts[i].map(fmt1).join(' ')}`);
    }
    aviso('Trazo guardado en el robot: el botón Reproducir de la consola lo recorre sin PC.', true);
  });
  $('btnRepro').onclick = () => tarea(async () => {
    aviso('Reproduciendo en bucle. «Frenar suave» o el botón de la consola lo detienen.', true);
    E.escena.limpiarEstelas();
    await robot.comando('repro');
  });
  $('btnBorrarConsola').onclick = () => { if (confirm('¿Borrar los puntos guardados en el robot?')) tarea(() => robot.comando('borrar')); };
}
