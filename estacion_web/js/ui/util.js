// Utilidades de pantalla que usan todos los modulos de ui/: buscar elementos, avisos, registro, formatos.

export const $ = id => document.getElementById(id);
export const fmt1 = v => (Math.round(v * 10) / 10).toFixed(1);
// largo de una polilinea de puntos 3D (mm)
export const largo = pts => pts.reduce((s, p, i) => i ? s + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1], p[2] - pts[i - 1][2]) : 0, 0);

// una linea en la pestaña Registro
export function log(txt, clase = '') {
  const d = document.createElement('div');
  d.textContent = txt;
  if (clase) d.className = clase;
  const L = $('log');
  L.appendChild(d);
  while (L.childNodes.length > 800) L.removeChild(L.firstChild);
  L.scrollTop = L.scrollHeight;
}

// cartel flotante sobre la vista 3D (rojo, o azul si info)
let tAviso = 0;
export function aviso(txt, info = false, ms = 4000) {
  const a = $('aviso');
  a.textContent = txt;
  a.className = 'aviso' + (info ? ' info' : '');
  a.style.display = 'block';
  clearTimeout(tAviso);
  tAviso = setTimeout(() => { a.style.display = 'none'; }, ms);
}
