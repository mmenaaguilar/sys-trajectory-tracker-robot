// Simulacion: validar el programa (alcance y seguridad), reproducirlo en la vista 3D y las graficas de
// angulos y torques de Configuración › Análisis.
// «▶ Simular» (abajo) y la barra de tiempo reproducen la simulacion del MODO ACTIVO: la del programa,
// o la que registre el modo (por ejemplo la particula libre, ui/particula-ui.js). Es lo unico que se usa
// sin robot; la barra de arriba es para el robot fisico.
import * as kin from '../nucleo/kin.js';
import { simularPrograma, P as PSIM } from '../nucleo/simulador.js';
import * as dinamica from '../nucleo/dinamica.js';
import { CONFIG } from '../config.js';
import { E } from './estado.js';
import { $, aviso } from './util.js';
import { Grafica } from './graficas.js';
import { dibujarTodo } from './programa.js';
import { firmaProg } from './ejecucion.js';

// ---------------- validacion ----------------
let tVal = 0;
export function validar() {
  clearTimeout(tVal);
  tVal = setTimeout(() => {
    const t0 = performance.now();
    // si el programa cambio despues de frenar, ya no se puede reanudar
    // (un reanudar externo, con su propio seguir(), decide solo si sigue valido)
    if (E.reanudar && !E.reanudar.seguir && E.reanudar.firma !== firmaProg()) { E.reanudar = null; if (!E.ocupado) $('lblProg').textContent = ''; }
    E.sim = simularPrograma(E.prog.trazos, [0, 0, 0, 0], { velMm: +$('vel').value });
    E.estadoTrazos = E.prog.trazos.map(() => ({ malDesde: Infinity }));
    for (const p of E.sim.problemas) if (E.estadoTrazos[p.trazo]) E.estadoTrazos[p.trazo].malDesde = Math.max(0, p.indice);
    if (simActiva() === E.sim) {   // el reproductor muestra el programa (no otra simulacion del modo activo)
      $('tiempo').max = Math.max(1, E.sim.frames.length - 1);
      E.rep.i = Math.min(E.rep.i, E.sim.frames.length - 1);
      actualizarTiempo();
    }
    dibujarTodo();
    if ($('p-config').classList.contains('activa')) graficar();
    else graficasViejas = true;
    console.log('simulacion', (performance.now() - t0).toFixed(0), 'ms');
  }, 150);
}

// ---------------- reproduccion de la simulacion ----------------
// la simulacion que reproduce «▶ Simular»: la del modo activo si registra una; si no, la del programa
export function simActiva() {
  const m = E.modos[E.modo];
  return m?.simulacion ? m.simulacion() : E.sim;
}
// Un modo puede tener una simulacion EN VIVO (simVivo): no existe completa de antemano, se va generando
// mientras se reproduce, igual que con el robot. Entonces la barra de tiempo solo muestra el avance (no se
// puede adelantar) y cada «▶ Simular» desde el principio es un recorrido nuevo.
//   simVivo.empezar()     recorrido nuevo
//   simVivo.asegurar(i)   generar lo necesario para poder mostrar el cuadro i (con margen)
//   simVivo.estado(i)     { texto, frac } para la barra de tiempo
const simVivo = () => E.modos[E.modo]?.simVivo || null;
// al cambiar de modo o de simulacion: el reproductor vuelve al principio de la simulacion activa
export function refrescarReproductor() {
  pausa();
  E.rep.i = 0;
  E.escena.limpiarEstelas();
  const s = simActiva();
  $('tiempo').max = Math.max(1, (s ? s.frames.length : 1) - 1);
  $('tiempo').disabled = !!simVivo();   // en vivo no se adelanta: la barra solo muestra el avance
  actualizarTiempo();
  if (!E.robot?.conectado) mostrarCuadro(0);   // con robot el gemelo sigue al robot real
}
function actualizarTiempo() {
  const vivo = simVivo();
  if (vivo) {
    const e = vivo.estado(E.rep.i);
    $('tiempo').max = 1000; $('tiempo').value = Math.round(1000 * e.frac);
    $('lblTiempo').textContent = e.texto;
    return;
  }
  const sim = simActiva(), n = sim ? sim.frames.length : 0;
  $('tiempo').value = E.rep.i;
  $('lblTiempo').textContent = `${(E.rep.i * PSIM.DT).toFixed(1)} / ${(n * PSIM.DT).toFixed(1)} s`;
  if (sim === E.sim) { gAng?.marcar(E.rep.i * PSIM.DT); gTau?.marcar(E.rep.i * PSIM.DT); }   // las graficas son del programa
}
function mostrarCuadro(i) {
  const f = simActiva()?.frames[i];
  if (!f) return;
  E.escena.setQ(f.q);
  E.escena.setLed(f.led);
}
export function play() {
  const rep = E.rep, escena = E.escena, vivo = simVivo();
  // en vivo: desde el principio (o al terminar) se empieza un recorrido nuevo; si estaba en pausa, sigue
  if (vivo) {
    const s = simActiva();
    if (!s || rep.i === 0 || rep.i >= s.frames.length - 1) { rep.i = 0; if (!vivo.empezar()) return; }
  }
  const sim = simActiva();
  if (sim === E.sim ? (!sim || !E.prog.trazos.length) : (!sim || sim.frames.length < 2)) {
    aviso(sim === E.sim ? 'El programa está vacío.' : 'No hay nada para simular en este modo.', true); return;
  }
  if (rep.i >= sim.frames.length - 1) { rep.i = 0; escena.limpiarEstelas(); }
  if (rep.i === 0) escena.limpiarEstelas();
  rep.activa = true;
  rep.ultimo = performance.now();
  escena.dejarTelemetria();
  escena.mostrarFantasma(null);
  $('btnPlay').textContent = '❚❚ Pausa';
  requestAnimationFrame(paso);
}
export function pausa() {
  E.rep.activa = false;
  $('btnPlay').textContent = '▶ Simular';
}
function paso(ahora) {
  const rep = E.rep;
  if (!rep.activa) return;
  const avanzar = Math.floor((ahora - rep.ultimo) / 1000 * rep.vel / PSIM.DT);
  simVivo()?.asegurar(rep.i + Math.max(avanzar, 1));   // en vivo: genera lo que falta antes de mostrarlo
  const sim = simActiva();
  if (avanzar > 0) {
    rep.ultimo += avanzar * PSIM.DT * 1000 / rep.vel;
    for (let k = 0; k < avanzar && rep.i < sim.frames.length - 1; k++) {
      rep.i++;
      const f = sim.frames[rep.i];
      E.escena.agregarEstela(kin.fk(f.q), f.led);
    }
    mostrarCuadro(rep.i);
    actualizarTiempo();
    if (rep.i >= sim.frames.length - 1) { pausa(); return; }
  }
  requestAnimationFrame(paso);
}

// ---------------- graficas ----------------
let gAng = null, gTau = null, graficasViejas = true;
function graficar() {
  const NOMBRES_J = CONFIG.juntas.nombres, sim = E.sim;
  graficasViejas = false;
  if (!gAng) {
    gAng = new Grafica($('grafAng'), { unidad: '°', series: NOMBRES_J.map(n => ({ nombre: n })), refs: [{ valor: 80, etiqueta: 'límite ±80°' }, { valor: -80, etiqueta: '' }], simetrica: true, decimales: 1 });
    gTau = new Grafica($('grafTau'), { unidad: 'N·m', series: NOMBRES_J.map(n => ({ nombre: n })), refs: [{ valor: dinamica.TAU_BLOQUEO, etiqueta: 'torque máximo del SG90 (1,8 kg·cm)' }, { valor: -dinamica.TAU_BLOQUEO, etiqueta: '' }], simetrica: true, decimales: 3 });
  }
  if (!sim || sim.frames.length < 3) { gAng.datos([], []); gTau.datos([], []); $('tablaTau').innerHTML = ''; return; }
  // se grafica cada 2 cuadros (40 ms): alcanza y es rapido
  const fr = sim.frames.filter((_, i) => i % 2 === 0);
  const t = fr.map(f => f.t);
  gAng.datos(t, [0, 1, 2, 3].map(j => fr.map(f => f.q[j])));
  const tau = dinamica.torques(fr, 2 * PSIM.DT);
  gTau.datos(t, [0, 1, 2, 3].map(j => tau.map(v => v[j])));
  const max = [0, 1, 2, 3].map(j => Math.max(...tau.map(v => Math.abs(v[j]))));
  $('tablaTau').innerHTML = '<table><tr><th>Junta</th><th>Torque máx.</th><th>% del SG90</th></tr>'
    + max.map((m, j) => `<tr><td>${NOMBRES_J[j]}</td><td>${m.toFixed(3)} N·m</td><td>${(100 * m / dinamica.TAU_BLOQUEO).toFixed(0)} %</td></tr>`).join('')
    + '</table><p class="nota">El hombro es el que más trabaja: carga el peso de todo el brazo. Por debajo de ~50 % el SG90 sigue la trayectoria sin problema.</p>';
}
// al abrir Configuración: las graficas se calculan si quedaron viejas y se redibujan con el tamaño visible
export function alMostrarConfig() {
  if (graficasViejas) setTimeout(graficar, 30);
  setTimeout(() => { gAng?.dibujar(); gTau?.dibujar(); }, 30);
}

export function iniciarSimulacion() {
  const rep = E.rep;
  // las graficas necesitan la tarjeta abierta para medir su ancho (ui/tarjetas.js)
  document.addEventListener('tarjeta:abierta', e => { if (e.detail === 'analisis') alMostrarConfig(); });
  $('btnPlay').onclick = () => rep.activa ? pausa() : play();
  $('tiempo').oninput = () => { pausa(); rep.i = +$('tiempo').value; mostrarCuadro(rep.i); actualizarTiempo(); };
  $('selVelRep').onchange = () => { rep.vel = +$('selVelRep').value; };
  $('btnBorrarEstela').onclick = () => E.escena.limpiarEstelas();
  document.querySelectorAll('[data-vista]').forEach(b => b.onclick = () => E.escena.vista(b.dataset.vista));
  $('vel').oninput = () => { $('lblVel').textContent = $('vel').value; validar(); };
}
