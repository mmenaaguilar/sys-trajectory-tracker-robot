// Pestaña Programa: cambios con historial (deshacer), guardado en el navegador, lista de trazos,
// tabla de puntos, resumen, cursor 3D y abrir / guardar el programa como .json.
import * as kin from '../nucleo/kin.js';
import { CONFIG } from '../config.js';
import { E } from './estado.js';
import { $, fmt1, largo, aviso } from './util.js';
import { validar } from './simulacion.js';
import { sincronizarPieza } from './crear-ui.js';
import { pestana } from './pestanas.js';

// ---------------- cambios, historial, guardado ----------------
export function cambio(fn) {
  E.historial.push(JSON.stringify({ prog: E.prog, sel: E.sel }));
  if (E.historial.length > 60) E.historial.shift();
  fn();
  despuesDeCambio();
}
export function deshacer() {
  const h = E.historial.pop();
  if (!h) return;
  const d = JSON.parse(h);
  E.prog = d.prog; E.sel = d.sel;
  despuesDeCambio();
}
export function despuesDeCambio() {
  localStorage.setItem(CONFIG.guardado.programa, JSON.stringify(E.prog));
  sincronizarPieza();
  validar();
  dibujarTodo();
}
export function dibujarTodo() {
  E.escena.dibujarPrograma(E.prog.trazos, E.estadoTrazos, E.sel);
  renderLista();
  renderDetalle();
  renderResumen();
}

// resumen (arriba en Programa y en Configuración › Análisis)
export function renderResumen() {
  const prog = E.prog, sim = E.sim;
  const nP = prog.trazos.reduce((s, t) => s + t.puntos.length, 0);
  const L = prog.trazos.reduce((s, t) => s + largo(t.puntos), 0);
  const prob = sim?.problemas || [];
  const estado = !prog.trazos.length ? '<span>Programa vacío: agrega puntos o crea una figura.</span>'
    : prob.length ? `<span class="mal">✗ ${prob.length} problema${prob.length > 1 ? 's' : ''}</span>`
      : '<span class="ok">✓ Todo alcanzable y seguro</span>';
  const lista = prob.map((p, i) => `<li data-i="${i}">Trazo ${p.trazo + 1}${p.indice >= 0 ? ', punto ' + (p.indice + 1) : ''}: ${p.msg}</li>`).join('');
  const html = `<div class="grande">${estado}</div>
    <div>${prog.trazos.length} trazo(s) · ${nP} puntos · ${Math.round(L)} mm dibujados · ${sim ? sim.duracion.toFixed(1) : '–'} s en el robot</div>
    ${lista ? '<ul>' + lista + '</ul>' : ''}`;
  for (const id of ['resumen', 'resSim']) {
    $(id).innerHTML = html;
    $(id).querySelectorAll('li').forEach(li => li.onclick = () => {
      const p = prob[+li.dataset.i];
      seleccionar(p.trazo, Math.max(0, p.indice));
    });
  }
}

// ---------------- lista de trazos ----------------
function renderLista() {
  const div = $('listaTrazos');
  div.innerHTML = '';
  E.prog.trazos.forEach((tz, i) => {
    const mal = E.estadoTrazos[i] && E.estadoTrazos[i].malDesde < Infinity;
    const el = document.createElement('div');
    el.className = 'trazo' + (E.sel.trazo === i ? ' sel' : '');
    el.innerHTML = `<span class="${mal ? 'estado-mal' : 'estado-ok'}">${mal ? '✗' : '✓'}</span>
      <div class="nombre">${i + 1}. ${tz.nombre || 'Trazo'}<small>${tz.puntos.length} puntos · ${Math.round(largo(tz.puntos))} mm</small></div>
      <button data-a="sube" title="Subir">↑</button><button data-a="baja" title="Bajar">↓</button>
      <button data-a="dup" title="Duplicar">⧉</button><button data-a="inv" title="Invertir sentido">⇄</button><button data-a="borra" title="Borrar">✕</button>`;
    el.onclick = e => {
      const a = e.target.dataset?.a;
      if (!a) { seleccionar(i, -1); return; }
      e.stopPropagation();
      cambio(() => {
        const T = E.prog.trazos;
        if (a === 'sube' && i > 0) [T[i - 1], T[i]] = [T[i], T[i - 1]];
        if (a === 'baja' && i < T.length - 1) [T[i + 1], T[i]] = [T[i], T[i + 1]];
        if (a === 'dup') T.splice(i + 1, 0, JSON.parse(JSON.stringify(T[i])));
        if (a === 'inv') T[i].puntos.reverse();
        if (a === 'borra') { T.splice(i, 1); E.sel = { trazo: -1, punto: -1 }; }
      });
    };
    div.appendChild(el);
  });
}

function renderDetalle() {
  const div = $('detalleTrazo');
  const sel = E.sel;
  const tz = E.prog.trazos[sel.trazo];
  if (!tz) { div.innerHTML = ''; return; }
  const mal = E.estadoTrazos[sel.trazo]?.malDesde ?? Infinity;
  let filas = '';
  tz.puntos.forEach((p, k) => {
    filas += `<tr data-k="${k}" class="${k === sel.punto ? 'sel' : ''} ${k >= mal ? 'mal' : ''}"><td>${k + 1}${k === 0 ? ' (inicio)' : ''}</td>`
      + p.map((v, j) => `<td><input type="number" step="1" data-k="${k}" data-j="${j}" value="${fmt1(v)}"></td>`).join('')
      + `<td><button data-borrar="${k}" title="Borrar punto">✕</button></td></tr>`;
  });
  div.innerHTML = `<h3>Puntos del trazo ${sel.trazo + 1} <small>clic en un punto (aquí o en 3D) y arrástralo con las flechas</small></h3>
    <div class="fila"><label>Nombre <input type="text" id="nomTrazo" value="${tz.nombre || ''}"></label></div>
    <div class="tablaScroll"><table><tr><td>#</td><td>x</td><td>y</td><td>z</td><td></td></tr>${filas}</table></div>`;
  $('nomTrazo').onchange = e => cambio(() => { tz.nombre = e.target.value; });
  div.querySelectorAll('input[data-k]').forEach(inp => inp.onchange = () => cambio(() => { tz.puntos[+inp.dataset.k][+inp.dataset.j] = +inp.value; }));
  div.querySelectorAll('button[data-borrar]').forEach(b => b.onclick = () => cambio(() => {
    tz.puntos.splice(+b.dataset.borrar, 1);
    E.sel.punto = -1;
    if (!tz.puntos.length) { E.prog.trazos.splice(E.sel.trazo, 1); E.sel.trazo = -1; }
  }));
  div.querySelectorAll('tr[data-k]').forEach(tr => tr.onclick = e => { if (e.target.tagName !== 'INPUT' && e.target.tagName !== 'BUTTON') seleccionar(E.sel.trazo, +tr.dataset.k); });
  const filaSel = div.querySelector('tr.sel');
  if (filaSel) filaSel.scrollIntoView({ block: 'nearest' });
}

export function seleccionar(t, k) {
  E.sel = { trazo: t, punto: k };
  if (t >= 0 && k >= 0) {
    E.escena.moverCursorA(E.prog.trazos[t].puntos[k]);
    actualizarCursor(E.escena.posCursor(), false);
  }
  dibujarTodo();
}

// borrar el punto seleccionado (tecla Supr)
export function borrarPuntoSeleccionado() {
  cambio(() => {
    const tz = E.prog.trazos[E.sel.trazo];
    tz.puntos.splice(E.sel.punto, 1);
    E.sel.punto = -1;
    if (!tz.puntos.length) { E.prog.trazos.splice(E.sel.trazo, 1); E.sel.trazo = -1; }
  });
}

// ---------------- cursor ----------------
let arrastrando = false;
export function actualizarCursor(p, editar = true) {
  ['cx', 'cy', 'cz'].forEach((id, j) => { if (document.activeElement !== $(id)) $(id).value = fmt1(p[j]); });
  const s = kin.ikCentrado(p[0], p[1], p[2]);
  $('cursorOk').className = 'chip ' + (s ? 'ok' : 'mal');
  $('cursorOk').textContent = s ? 'alcanzable' : 'fuera de alcance';
  E.escena.colorCursor(!!s);
  E.escena.mostrarFantasma($('chkFantasma').checked && s && !E.rep.activa && E.modo === 'programa' ? s.q : null);
  // arrastrando con un punto seleccionado: lo mueve
  const sel = E.sel;
  if (editar && sel.trazo >= 0 && sel.punto >= 0 && E.prog.trazos[sel.trazo]) {
    if (!arrastrando) { E.historial.push(JSON.stringify({ prog: E.prog, sel: E.sel })); arrastrando = true; }
    E.prog.trazos[sel.trazo].puntos[sel.punto] = p.slice();
    E.escena.dibujarPrograma(E.prog.trazos, E.estadoTrazos, E.sel);
  }
}

// programa guardado en el navegador; la primera vez (o si se vacio) arranca vacio
export function cargarProgramaGuardado() {
  try {
    const g = JSON.parse(localStorage.getItem(CONFIG.guardado.programa));
    if (g && Array.isArray(g.trazos)) E.prog = g;
  } catch { /* sin programa guardado */ }
}

export function iniciarPrograma() {
  const escena = E.escena;
  escena.onSeleccion = (t, k) => { if (E.modo !== 'programa') return; pestana('programa'); seleccionar(t, k); };   // en otro modo los trazos no se ven
  escena.onCursor = p => actualizarCursor(p);
  escena.onFinArrastre = () => { if (arrastrando) { arrastrando = false; despuesDeCambio(); } };
  ['cx', 'cy', 'cz'].forEach(id => $(id).onchange = () => {
    const p = ['cx', 'cy', 'cz'].map(i => +$(i).value);
    escena.moverCursorA(p);
    actualizarCursor(p, false);
    if (E.sel.trazo >= 0 && E.sel.punto >= 0) cambio(() => { E.prog.trazos[E.sel.trazo].puntos[E.sel.punto] = p; });
  });
  $('chkFantasma').onchange = () => actualizarCursor(escena.posCursor(), false);

  $('btnAgregarPunto').onclick = () => cambio(() => {
    const p = escena.posCursor();
    if (!E.prog.trazos[E.sel.trazo]) { E.prog.trazos.push({ nombre: 'Puntos', puntos: [] }); E.sel.trazo = E.prog.trazos.length - 1; }
    const tz = E.prog.trazos[E.sel.trazo];
    const k = E.sel.punto >= 0 ? E.sel.punto + 1 : tz.puntos.length;
    tz.puntos.splice(k, 0, p);
    E.sel.punto = -1;
  });
  $('btnNuevoTrazo').onclick = () => cambio(() => {
    E.prog.trazos.push({ nombre: 'Puntos', puntos: [escena.posCursor()] });
    E.sel = { trazo: E.prog.trazos.length - 1, punto: -1 };
  });
  $('btnDeshacer').onclick = deshacer;
  $('btnNuevo').onclick = () => { if (confirm('¿Borrar todo el programa?')) cambio(() => { E.prog = { trazos: [] }; E.sel = { trazo: -1, punto: -1 }; }); };
  $('btnGuardar').onclick = () => {
    const blob = new Blob([JSON.stringify({ ...E.prog, L3: kin.K.L3 }, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'programa_brazo.json';
    a.click();
  };
  $('btnAbrir').onclick = () => $('fileAbrir').click();
  $('fileAbrir').onchange = async e => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      if (!Array.isArray(d.trazos)) throw new Error('no es un programa');
      cambio(() => { E.prog = { trazos: d.trazos, ...(d.pieza ? { pieza: d.pieza } : {}) }; E.sel = { trazo: -1, punto: -1 }; });
    } catch (err) { aviso('No se pudo abrir: ' + err.message); }
    e.target.value = '';
  };
}
