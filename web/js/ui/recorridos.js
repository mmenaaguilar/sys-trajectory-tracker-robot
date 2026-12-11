// Recorridos guardados: la lista «solo para ver» que usan los modos que graban recorridos (Partícula libre,
// Joystick). Muestra los trazos de Programa que salieron de ese modo, con nombre, puntos y largo; el mas
// nuevo arriba. ✕ lo borra de Programa (con Ctrl+Z se recupera, como al borrar en Programa). Sigue a Programa
// (guardar, renombrar, borrar, abrir) revisandolo cada 0,5 s, sin tocar programa.js.
//
//   listaGuardados({ lista, cantidad, nota, es })
//     lista, cantidad, nota   ids del contenedor, del «(N)» del titulo y de la nota de abajo
//     es(trazo)               true si el trazo salio de este modo
import { E } from './estado.js';
import { $, aviso } from './util.js';
import { cambio } from './programa.js';

const largo = p => p.reduce((s, q, i) => i ? s + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1], q[2] - p[i - 1][2]) : 0, 0);

export function listaGuardados({ lista, cantidad, nota, es }) {
  let firma = null;
  function mostrar() {
    const tzs = (E.prog?.trazos || []).filter(es);
    const f = JSON.stringify(tzs.map(t => [t.nombre, t.puntos.length]));
    if (f === firma) return;      // solo se redibuja si cambio algo en Programa
    firma = f;
    const div = $(lista);
    div.innerHTML = '';
    $(cantidad).textContent = tzs.length ? `(${tzs.length})` : '';
    $(nota).textContent = tzs.length ? 'Para ejecutarlos o editarlos: modo Programa.' : 'Todavía no guardaste recorridos.';
    for (const tz of tzs.slice().reverse()) {
      const el = document.createElement('div');
      el.className = 'trazo solo-vista';
      const nom = document.createElement('div');
      nom.className = 'nombre';
      nom.textContent = tz.nombre || 'Recorrido';
      const det = document.createElement('small');
      det.textContent = `${tz.puntos.length} puntos · ${Math.round(largo(tz.puntos))} mm`;
      const borrar = document.createElement('button');
      borrar.textContent = '✕';
      borrar.title = 'Eliminar (también de Programa)';
      borrar.addEventListener('click', () => {
        const i = E.prog.trazos.indexOf(tz);
        if (i < 0) return;
        cambio(() => { E.prog.trazos.splice(i, 1); E.sel = { trazo: -1, punto: -1 }; });
        aviso(`Eliminado «${tz.nombre}» (también de Programa). Ctrl+Z lo recupera.`, true, 4000);
        mostrar();
      });
      nom.appendChild(det); el.append(nom, borrar); div.appendChild(el);
    }
  }
  mostrar();
  setInterval(mostrar, 500);
  return mostrar;
}

// modal de ayuda: el boton abre, ✕ / clic afuera / Esc cierran (Esc sigue siendo PARO en app.js)
export function modalAyuda(boton, modal, cerrarBtn) {
  const m = $(modal);
  const cerrar = () => { m.hidden = true; };
  $(boton).addEventListener('click', () => { m.hidden = false; $(cerrarBtn).focus(); });
  $(cerrarBtn).addEventListener('click', cerrar);
  m.addEventListener('click', e => { if (e.target === m) cerrar(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') cerrar(); });
}
