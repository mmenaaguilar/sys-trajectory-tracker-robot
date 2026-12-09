// Herramientas para crear trazos: figuras, dibujo a mano, SVG y borde de una pieza (STL).
// Un "plano" convierte coordenadas 2D (u a la derecha, v hacia arriba, en mm) a puntos 3D del robot:
//  - vertical: frente al robot, como lo ve el publico parado delante (u -> +y, v -> +z)
//  - horizontal: visto desde arriba con el robot al fondo (u -> -y, v -> +x)
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';

export function aPlano(plano, centro, u, v) {
  return plano === 'horizontal'
    ? [centro[0] + v, centro[1] - u, centro[2]]
    : [centro[0], centro[1] + u, centro[2] + v];
}
export function dePlano(plano, centro, p) {
  return plano === 'horizontal' ? [centro[1] - p[1], p[0] - centro[0]] : [p[1] - centro[1], p[2] - centro[2]];
}

// subdivide cada tramo en partes iguales de a lo sumo 'paso' mm (conserva las esquinas)
export function remuestrear(pts, paso = 6) {
  if (pts.length < 2) return pts.map(p => p.slice());
  const out = [pts[0].slice()];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1], (b[2] ?? 0) - (a[2] ?? 0));
    if (d < 1e-6) continue;
    const n = Math.max(1, Math.ceil(d / paso));
    for (let k = 1; k <= n; k++) out.push(a.map((v, j) => v + (b[j] - v) * k / n));
  }
  return out;
}

// simplifica una polilinea 2D (Ramer-Douglas-Peucker)
export function simplificar(pts, tol = 0.4) {
  if (pts.length < 3) return pts;
  const dist = (p, a, b) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
    if (L === 0) return Math.hypot(p[0] - a[0], p[1] - a[1]);
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L));
    return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
  };
  let dmax = 0, idx = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = dist(pts[i], pts[0], pts[pts.length - 1]);
    if (d > dmax) { dmax = d; idx = i; }
  }
  if (dmax <= tol) return [pts[0], pts[pts.length - 1]];
  const a = simplificar(pts.slice(0, idx + 1), tol), b = simplificar(pts.slice(idx), tol);
  return a.slice(0, -1).concat(b);
}

// ===== PARAMETROS DE ESTE ARCHIVO =====
// ---- figuras (2D, centradas, de tamano ~1): para agregar una figura nueva, sumarla aqui ----
const FIG = {
  corazon: n => Array.from({ length: n + 1 }, (_, i) => {
    const t = 2 * Math.PI * i / n, s = Math.sin(t);
    return [16 * s * s * s / 17, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 17 + 0.1];
  }),
  circulo: n => Array.from({ length: n + 1 }, (_, i) => [Math.cos(2 * Math.PI * i / n), Math.sin(2 * Math.PI * i / n)]),
  cuadrado: () => [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]],
  estrella: () => Array.from({ length: 11 }, (_, i) => {
    const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.4 : 1;
    return [r * Math.cos(a), r * Math.sin(a)];
  }),
  espiral: n => Array.from({ length: 3 * n + 1 }, (_, i) => {
    const t = 6 * Math.PI * i / (3 * n), r = 0.12 + 0.88 * i / (3 * n);
    return [r * Math.cos(t), r * Math.sin(t)];
  }),
  infinito: n => Array.from({ length: n + 1 }, (_, i) => {
    const t = 2 * Math.PI * i / n, d = 1 + Math.sin(t) ** 2;
    return [Math.cos(t) / d, Math.sin(t) * Math.cos(t) / d * 1.4];
  }),
  onda: n => Array.from({ length: n + 1 }, (_, i) => [-1 + 2 * i / n, 0.45 * Math.sin(4 * Math.PI * i / n)]),
};
export const FIGURAS = Object.keys(FIG);

export function figura(tipo, { plano = 'vertical', centro = [130, 0, 130], tam = 70, vueltas = 1, paso = 6 } = {}) {
  let p2 = FIG[tipo](72);
  if (vueltas > 1 && tipo !== 'onda' && tipo !== 'espiral')
    for (let k = 1; k < vueltas; k++) p2 = p2.concat(FIG[tipo](72).slice(1));
  const pts = p2.map(([u, v]) => aPlano(plano, centro, u * tam / 2, v * tam / 2));
  return remuestrear(pts, paso);
}

// ordena trazos para viajar poco sin dibujar (vecino mas cercano, invirtiendo si conviene)
export function ordenarTrazos(lista) {
  const quedan = lista.slice(), out = [];
  let ant = [0, 0];
  while (quedan.length) {
    let mejor = 0, inv = false, dmin = Infinity;
    quedan.forEach((t, i) => {
      const a = Math.hypot(t[0][0] - ant[0], t[0][1] - ant[1]);
      const b = Math.hypot(t[t.length - 1][0] - ant[0], t[t.length - 1][1] - ant[1]);
      if (a < dmin) { dmin = a; mejor = i; inv = false; }
      if (b < dmin) { dmin = b; mejor = i; inv = true; }
    });
    let t = quedan.splice(mejor, 1)[0];
    if (inv) t = t.slice().reverse();
    out.push(t);
    ant = t[t.length - 1];
  }
  return out;
}

// polilineas 2D (en mm, y hacia arriba) -> trazos 3D en el plano, escaladas a 'ancho' mm
export function trazos2DaPlano(lineas, { plano, centro, ancho, paso = 6 }) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const l of lineas) for (const [x, y] of l) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const esc = ancho / Math.max(x1 - x0, y1 - y0, 1e-6), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const escaladas = lineas.map(l => simplificar(l.map(([x, y]) => [(x - cx) * esc, (y - cy) * esc]), 0.3)).filter(l => l.length >= 2);
  return ordenarTrazos(escaladas).map(l => remuestrear(l.map(([u, v]) => aPlano(plano, centro, u, v)), paso));
}

export function svgATrazos(texto, opciones) {
  const data = new SVGLoader().parse(texto);
  const lineas = [];
  for (const path of data.paths) {
    for (const sp of path.subPaths) {
      const largo = sp.getLength();
      const n = Math.max(8, Math.min(600, Math.round(largo / 0.5)));
      const pts = sp.getSpacedPoints(n).map(p => [p.x, -p.y]);   // en SVG la y va hacia abajo
      if (pts.length >= 2) lineas.push(pts);
    }
  }
  if (!lineas.length) throw new Error('El SVG no tiene trazos (si es texto, conviertelo a trazado en Inkscape: Trayecto > Objeto a trayecto).');
  return trazos2DaPlano(lineas, opciones);
}

// ---- borde de una pieza ----
// geometry: BufferGeometry del STL en mm (z arriba, apoyada en z=0). Devuelve los contornos 2D
// (en coordenadas de la pieza) del corte a la altura zc.
export function cortar(geometry, zc) {
  const pos = geometry.attributes.position.array, idx = geometry.index?.array;
  const n = idx ? idx.length / 3 : pos.length / 9;
  const v = i => [pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]];
  const segs = [];
  for (let t = 0; t < n; t++) {
    const tri = [0, 1, 2].map(k => v(idx ? idx[3 * t + k] : 3 * t + k));
    const cruces = [];
    for (let k = 0; k < 3; k++) {
      const a = tri[k], b = tri[(k + 1) % 3];
      if ((a[2] - zc) * (b[2] - zc) < 0) {
        const f = (zc - a[2]) / (b[2] - a[2]);
        cruces.push([a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1])]);
      }
    }
    if (cruces.length === 2) segs.push(cruces);
  }
  // une los segmentos en lazos (por puntos coincidentes)
  const clave = p => Math.round(p[0] * 100) + ',' + Math.round(p[1] * 100);
  const mapa = new Map();
  segs.forEach((s, i) => s.forEach((p, e) => { const k = clave(p); if (!mapa.has(k)) mapa.set(k, []); mapa.get(k).push([i, e]); }));
  const usado = new Array(segs.length).fill(false), lazos = [];
  for (let i = 0; i < segs.length; i++) {
    if (usado[i]) continue;
    usado[i] = true;
    const lazo = [segs[i][0], segs[i][1]];
    while (true) {
      const sig = (mapa.get(clave(lazo[lazo.length - 1])) || []).find(([j]) => !usado[j]);
      if (!sig) break;
      usado[sig[0]] = true;
      lazo.push(segs[sig[0]][1 - sig[1]]);
    }
    if (lazo.length > 3) lazos.push(lazo);
  }
  return lazos;
}

const area = l => l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
const largo = l => l.reduce((s, p, i) => i ? s + Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) : 0, 0);

// recorrido sobre el borde superior: 'exterior', 'interior' o 'centro' (mitad de la pared)
export function bordeSuperior(geometry, { x, y, rot = 0, altura = 10, modo = 'centro', paso = 6 }) {
  geometry.computeBoundingBox();
  const ztop = geometry.boundingBox.max.z;
  const lazos = cortar(geometry, ztop - 0.6).map(l => simplificar(l, 0.1)).sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)));
  if (!lazos.length) throw new Error('No se encontro el borde superior de la pieza.');
  let lazo = lazos[0];
  if (modo !== 'exterior' && lazos.length > 1) {
    const inn = lazos[1];
    if (modo === 'interior') lazo = inn;
    else {   // centro: para cada punto del exterior, el medio con el punto mas cercano del interior
      const ext = remuestrear(lazos[0].map(p => [p[0], p[1], 0]), 1);
      const ini = remuestrear(inn.map(p => [p[0], p[1], 0]), 1);
      lazo = ext.map(p => {
        let m = ini[0], dm = Infinity;
        for (const q of ini) { const d = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2; if (d < dm) { dm = d; m = q; } }
        return [(p[0] + m[0]) / 2, (p[1] + m[1]) / 2];
      });
      lazo = simplificar(lazo, 0.15);
    }
  }
  // cerrar, empezar por el punto mas cercano al robot y girar siempre igual
  if (area(lazo) < 0) lazo = lazo.slice().reverse();
  const c = Math.cos(rot * Math.PI / 180), s = Math.sin(rot * Math.PI / 180);
  let pts = lazo.map(([px, py]) => [x + c * px - s * py, y + s * px + c * py, ztop + altura]);
  let k0 = 0;
  pts.forEach((p, i) => { if (Math.hypot(p[0], p[1]) < Math.hypot(pts[k0][0], pts[k0][1])) k0 = i; });
  pts = pts.slice(k0).concat(pts.slice(0, k0));
  pts.push(pts[0].slice());
  return { puntos: remuestrear(pts, paso), ztop, largo: largo(lazo) };
}
