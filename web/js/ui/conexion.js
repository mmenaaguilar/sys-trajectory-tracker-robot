// Conexion con el robot: crea el objeto Robot (robot/serie.js) con sus avisos, el boton Conectar, el
// estado de los botones segun haya robot o no, los eventos que manda el Arduino (#...) y tarea(), que
// ejecuta una cosa a la vez en el robot.
import * as kin from '../nucleo/kin.js';
import { Robot } from '../robot/serie.js';
import { E } from './estado.js';
import { $, aviso, log } from './util.js';
import { mostrarAjuste, guardarAjuste, enviarAjuste, cambiarL3, renderConsola } from './configuracion.js';
import { textoReanudar } from './ejecucion.js';
import { actualizarSelector } from './modos.js';

export function crearRobot() {
  return new Robot({
    onLinea: l => {
      log(l, l.startsWith('#') ? 'ev' : '');
      if (l.startsWith('En marcha')) E.ledRobot = true;
      // 'vib N' o 'comp N' escritos a mano en el Registro: el panel de ajuste los refleja
      const m = /^(vib|comp) = ([\d.]+)/.exec(l);
      if (m && E.ajuste[m[1]] !== +m[2]) { E.ajuste[m[1]] = +m[2]; mostrarAjuste(); guardarAjuste(); }
    },
    onAngulos: q => {
      E.robotQ = q;   // ultima postura del robot: sirve para saber donde freno
      for (const f of E.oyentes.angulos) f(q);
      if (E.rep.activa) return;
      E.escena.seguirTelemetria(q);
      E.escena.setLed(E.ledRobot);
      E.escena.agregarEstela(kin.fk(q), E.ledRobot);
    },
    onEvento: eventoRobot,
    onDesconexion: () => { actualizarConexion(); aviso('Se desconectó el robot.'); },
  });
}

// estado de la barra superior y de los botones que necesitan robot
export function actualizarConexion() {
  const c = E.robot.conectado, ocupado = E.ocupado;
  $('estado').className = 'pill ' + (c ? 'con' : 'sim');
  $('estado').textContent = c ? 'Robot conectado' : 'Simulación (sin robot)';
  $('lblConectar').textContent = c ? 'Desconectar' : 'Conectar robot';
  $('btnConectar').title = c ? 'Desconectar el robot' : 'Conectar el Arduino por USB';
  $('progreso').classList.toggle('visible', ocupado);
  if (!c) { E.reanudar = null; E.robotQ = null; }   // al reconectar el Arduino se reinicia: no se puede seguir
  // boton unico: ▶ (ejecutar o reanudar) cuando esta libre, ⏸ (frenar suave) mientras trabaja.
  // La barra de arriba es para el robot fisico: sin robot queda apagada en todos los modos (para probar
  // sin robot esta «▶ Simular», abajo). Lo que hace ▶ depende del modo activo (ui/modos.js).
  const m = E.modos[E.modo];
  // un modo «solo escucha» (joystick): la web no manda nada que le quite el control a la consola; queda PARO
  const escucha = !!m?.soloEscucha;
  const b = $('btnEjecutar'), txt = !c ? 'Conecta el robot para ejecutar (sin robot: «▶ Simular», abajo)'
    : escucha ? `Modo ${m.nombre}: la web solo escucha (PARO sigue activo)`
    : ocupado ? 'Frenar suave (después, ▶ permite reanudar)'
      : E.reanudar ? 'Reanudar o empezar de cero'
        : E.modo === 'programa' || !m ? 'Ejecutar en el robot' : m.titulo || `Iniciar: ${m.nombre}`;
  b.classList.toggle('frenar', ocupado);
  b.classList.toggle('reanudar', !ocupado && !!E.reanudar);
  b.title = txt; b.setAttribute('aria-label', txt);
  b.disabled = !c || escucha;
  actualizarSelector();   // el selector de modo se bloquea mientras el robot trabaja
  for (const id of ['btnHome', 'btnSoltar', 'btnLeerConsola', 'btnTrazoAConsola', 'btnRepro', 'btnBorrarConsola', 'btnCmd'])
    $(id).disabled = !c || ocupado || escucha;
  $('infoRobot').innerHTML = c
    ? `<div class="grande ok">Conectado</div><div>La réplica 3D sigue al robot real. ${ocupado ? '<b>Ejecutando…</b>' : ''}</div>`
    : `<div class="grande">Sin robot</div><div>${Robot.disponible() ? 'Conecta el Arduino por USB y pulsa «Conectar robot».' : 'Para conectar el robot abre esta página en Chrome o Edge.'} Todo lo demás funciona en simulación.</div>`;
  if (!c) E.escena.dejarTelemetria();
}

// eventos que manda el Arduino: lineas que empiezan con '#'
function eventoRobot(tipo, arg) {
  for (const f of E.oyentes.evento) f(tipo, arg);
  const escena = E.escena;
  if (tipo === 'INFO') {
    const i = arg.indexOf('L3');
    if (i >= 0) {
      const l3 = +arg[i + 1];
      if (Math.abs(l3 - kin.K.L3) > 0.05) { $('l3').value = l3; cambiarL3(l3); aviso(`L3 del robot: ${l3} mm (actualizado).`, true); }
    }
  } else if (tipo === 'PUNTO') {
    const k = +arg[0];
    E.consolaPuntos[k] = arg.slice(1, 4).map(Number);
    E.consolaPuntos.length = Math.max(E.consolaPuntos.length, k + 1);
    renderConsola();
    if (!E.ocupado) aviso(`Consola: punto ${k + 1} guardado (${E.consolaPuntos[k].map(v => v.toFixed(0)).join(', ')})`, true, 2000);
  } else if (tipo === 'PROG') {
    E.consolaPuntos.length = +arg[0];
    renderConsola();
  } else if (tipo === 'PLANO') aviso(arg[0] === '1' ? 'Joystick: plano vertical (subir/bajar)' : 'Joystick: plano horizontal', true, 1800);
  else if (tipo === 'LIMITE') aviso('Borde de la zona segura: el robot no sigue en esa dirección.', false, 1500);
  else if (tipo === 'JOG') aviso('Moviendo con el joystick', true, 1500);
  else if (tipo === 'REPRO') { aviso('Reproduciendo el programa de la consola', true, 2000); escena.limpiarEstelas(); }
  else if (tipo === 'FIN') { E.ledRobot = false; escena.setLed(false); }
}

// ejecuta fn en el robot si no hay otra cosa en marcha; muestra el error si falla
export async function tarea(fn) {
  if (E.ocupado) return;
  E.ocupado = true;
  $('barraProg').style.width = '0';
  actualizarConexion();
  try { await fn(); }
  catch (err) { aviso(err.message); log(err.message, 'err'); }
  finally { E.ocupado = false; E.ledRobot = false; actualizarConexion(); $('lblProg').textContent = E.reanudar ? textoReanudar(E.reanudar) : ''; }
}

export function iniciarConexion() {
  const robot = E.robot;
  $('btnConectar').onclick = async () => {
    if (robot.conectado) { await robot.desconectar(); actualizarConexion(); return; }
    if (!Robot.disponible()) { aviso('Este navegador no tiene Web Serial: usa Chrome o Edge.'); return; }
    try {
      aviso('Conectando… (el Arduino se reinicia, tarda ~2 s)', true);
      await robot.conectar();
      actualizarConexion();
      await enviarAjuste();
      aviso('Robot conectado.', true, 2000);
      await robot.comando('prog').catch(() => {});
      E.modos[E.modo]?.alConectar?.();   // el modo activo puede preparar el robot (por ejemplo el joystick)
    } catch (err) { aviso('No se pudo conectar: ' + err.message); actualizarConexion(); }
  };
}
