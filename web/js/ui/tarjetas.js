// Diseño del panel derecho: tarjetas plegables y ayudas (i).
//  - Tarjeta: <section class="tarjeta" data-t="id" [data-cerrada]> con <header class="cab"> y <div class="cont">.
//    Clic en la cabecera la pliega o despliega; se recuerda en el navegador (CONFIG.guardado.tarjetas).
//    data-cerrada = plegada la primera vez. Plegada muestra un resumen corto (<span class="resum" data-resumen>).
//    Al abrirse avisa con el evento 'tarjeta:abierta' (detail = id), por ejemplo para redibujar graficas.
//  - Ayuda: <button class="info" data-ayuda="texto"> abre una burbuja chica pegada al icono; se cierra con
//    clic afuera o Esc. (Los (i) sin data-ayuda, como Partícula y Joystick, abren su propio modal.)
import { CONFIG } from '../config.js';
import { E } from './estado.js';
import { $ } from './util.js';

// resumenes de las tarjetas plegadas (se recalculan cada medio segundo; son baratos)
const RESUMEN = {
  consola: () => { const n = E.consolaPuntos.length; return n ? `${n} punto${n > 1 ? 's' : ''}` : 'sin puntos'; },
  l3: () => `${$('l3').value} mm`,
  analisis: () => !E.sim || !E.prog.trazos.length ? 'sin programa'
    : `${E.sim.duracion.toFixed(1)} s · ${E.sim.problemas.length ? E.sim.problemas.length + ' problema(s)' : 'sin problemas'}`,
};

function leer() { try { return JSON.parse(localStorage.getItem(CONFIG.guardado.tarjetas)) || {}; } catch { return {}; } }

function iniciarPlegado() {
  const guardado = leer();
  for (const t of document.querySelectorAll('.tarjeta[data-t]')) {
    const id = t.dataset.t;
    const cerrada = id in guardado ? guardado[id] : t.hasAttribute('data-cerrada');
    t.classList.toggle('cerrada', cerrada);
    const cab = t.querySelector(':scope > .cab');
    cab.setAttribute('role', 'button');
    cab.tabIndex = 0;
    const alternar = () => {
      const c = !t.classList.contains('cerrada');
      t.classList.toggle('cerrada', c);
      const g = leer(); g[id] = c; localStorage.setItem(CONFIG.guardado.tarjetas, JSON.stringify(g));
      cab.setAttribute('aria-expanded', !c);
      if (!c) document.dispatchEvent(new CustomEvent('tarjeta:abierta', { detail: id }));
    };
    cab.setAttribute('aria-expanded', !cerrada);
    cab.addEventListener('click', e => { if (!e.target.closest('button, input, select, label')) alternar(); });
    cab.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target === cab) { e.preventDefault(); alternar(); } });
  }
}

function actualizarResumenes() {
  for (const s of document.querySelectorAll('.resum[data-resumen]')) {
    const f = RESUMEN[s.dataset.resumen];
    if (f) s.textContent = f();
  }
}

// burbuja de ayuda: una sola a la vez
let burbuja = null, de = null;
function cerrarBurbuja() { burbuja?.remove(); burbuja = null; de = null; }
function abrirBurbuja(btn) {
  if (de === btn) { cerrarBurbuja(); return; }
  cerrarBurbuja();
  const d = document.createElement('div');
  d.className = 'burbuja';
  d.setAttribute('role', 'tooltip');
  d.textContent = btn.dataset.ayuda;
  document.body.appendChild(d);
  const r = btn.getBoundingClientRect(), w = d.offsetWidth;
  const x = Math.max(8, Math.min(window.innerWidth - w - 8, r.left - 14));
  d.style.left = x + 'px';
  d.style.top = (r.bottom + 9) + 'px';
  d.style.setProperty('--flecha', (r.left + r.width / 2 - x - 6) + 'px');
  // si no entra abajo, va arriba del icono
  if (r.bottom + 9 + d.offsetHeight > window.innerHeight - 8) { d.style.top = (r.top - 9 - d.offsetHeight) + 'px'; d.classList.add('arriba'); }
  burbuja = d; de = btn;
}

export function iniciarTarjetas() {
  iniciarPlegado();
  actualizarResumenes();
  setInterval(actualizarResumenes, 500);
  document.addEventListener('click', e => {
    const b = e.target.closest('button.info[data-ayuda]');
    if (b) { e.stopPropagation(); abrirBurbuja(b); return; }
    if (!e.target.closest('.burbuja')) cerrarBurbuja();
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') cerrarBurbuja(); });   // Esc sigue siendo PARO (app.js)
  document.querySelectorAll('.panel').forEach(p => p.addEventListener('scroll', cerrarBurbuja));
  window.addEventListener('resize', cerrarBurbuja);
}
