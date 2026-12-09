// Modos de trabajo (selector con iconos en la barra superior). El ▶ de la barra actua segun el modo
// activo. Cada modo se registra solo (Programa en ejecucion.js, Partícula libre en particula-ui.js); el
// selector se arma con lo registrado. El modo activo queda en E.modo y en <body data-modo="...">, para
// que el CSS muestre u oculte lo que corresponde (por ejemplo las secciones de la pestaña Crear).
//
//   registrarModo(id, { nombre, icono, orden, ejecutar, previaSinRobot, alCambiar })
//     icono           SVG (24x24, trazo currentColor)
//     ejecutar()      lo que hace ▶ en este modo (sin ejecutar = el ▶ de Programa)
//     previaSinRobot  true: sin robot conectado el ▶ sigue activo y ejecutar() muestra una vista previa
//     alCambiar(on)   aviso al activar (true) o desactivar (false) el modo
import { E } from './estado.js';
import { $ } from './util.js';
import { actualizarConexion } from './conexion.js';

export function registrarModo(id, def) { E.modos[id] = { id, orden: 9, ...def }; }
export const modoActivo = () => E.modos[E.modo];

export function cambiarModo(id) {
  if (id === E.modo || !E.modos[id] || E.ocupado) return;
  const antes = E.modos[E.modo];
  E.modo = id;
  document.body.dataset.modo = id;
  pintar();
  antes?.alCambiar?.(false);
  E.modos[id].alCambiar?.(true);
  actualizarConexion();   // titulo y estado del ▶ segun el modo
}

// el selector: el modo activo resaltado; bloqueado mientras el robot trabaja
function pintar() {
  for (const b of $('modos').querySelectorAll('button')) {
    const on = b.dataset.modo === E.modo;
    b.classList.toggle('activo', on);
    b.setAttribute('aria-pressed', on);
    b.disabled = E.ocupado;
  }
}
export function actualizarSelector() { if ($('modos').children.length) pintar(); }

export function iniciarModos() {
  const div = $('modos');
  div.innerHTML = '';
  for (const m of Object.values(E.modos).sort((a, b) => a.orden - b.orden)) {
    const b = document.createElement('button');
    b.className = 'icono';
    b.dataset.modo = m.id;
    b.title = 'Modo: ' + m.nombre;
    b.setAttribute('aria-label', 'Modo ' + m.nombre);
    b.innerHTML = m.icono;
    b.onclick = () => cambiarModo(m.id);
    div.appendChild(b);
  }
  document.body.dataset.modo = E.modo;
  pintar();
}
