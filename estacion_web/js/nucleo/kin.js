// Cinematica del brazo: copia fiel de firmware/EstacionBrazo/kin.h (mismas formulas y mismas reglas).
// Ejes: origen en la mesa bajo el eje de la base, Z arriba, X al frente, Y a la izquierda. mm y grados.
// q[0] base (+ gira a la izquierda), q[1] hombro, q[2] codo, q[3] muneca (+ doblan hacia el frente).
// phi = inclinacion de la punta respecto a la vertical, hacia afuera (0 arriba, 90 horizontal, 180 abajo).
import { CONFIG } from '../config.js';

// ===== PARAMETROS DE ESTE ARCHIVO =====
// Copia exacta de firmware/EstacionBrazo/kin.h: si se cambia alla, se cambia aqui (y al reves).
// L3 (largo de la punta) es configuracion general: viene de config.js (= L3_PUNTA del firmware).
export const K = {
  A0: 5.57,     // mm: eje del hombro, adelante del eje de la base
  H0: 49.95,    // mm: altura del eje del hombro sobre la mesa
  L1: 55.2,     // mm: hombro -> codo
  L2: 50.2,     // mm: codo -> muneca
  L3: CONFIG.punta.L3,   // mm: muneca -> punta (se actualiza al conectar con setL3)
  DLAT: -3.4,   // mm: desplazamiento lateral de la punta respecto al plano del brazo
  QMIN: -80, QMAX: 80,   // grados: limites de cada servo
  ZMIN: 12,     // mm: todo el brazo por encima de la mesa
  RBASE: 45, ZBASE: 50,  // mm: sin bajar de ZBASE dentro de RBASE alrededor de la base
};
const D2R = Math.PI / 180, R2D = 180 / Math.PI;

export function setL3(v) { K.L3 = v; }

export function fk(q) {
  const a1 = q[1] * D2R, a12 = (q[1] + q[2]) * D2R, a123 = (q[1] + q[2] + q[3]) * D2R;
  const r = K.A0 + K.L1 * Math.sin(a1) + K.L2 * Math.sin(a12) + K.L3 * Math.sin(a123);
  const z = K.H0 + K.L1 * Math.cos(a1) + K.L2 * Math.cos(a12) + K.L3 * Math.cos(a123);
  const c = Math.cos(q[0] * D2R), s = Math.sin(q[0] * D2R);
  return [r * c - K.DLAT * s, r * s + K.DLAT * c, z];
}

// limites de cada servo y que el brazo no toque la mesa ni la base
export function seguro(q) {
  for (let i = 0; i < 4; i++) if (q[i] < K.QMIN - 0.01 || q[i] > K.QMAX + 0.01) return false;
  const a = [q[1] * D2R, (q[1] + q[2]) * D2R, (q[1] + q[2] + q[3]) * D2R];
  const L = [K.L1, K.L2, K.L3];
  let x = K.A0, z = K.H0;
  for (let k = 0; k < 3; k++) {
    for (let f = 1; f <= 2; f++) {
      const xx = x + 0.5 * f * L[k] * Math.sin(a[k]);
      const zz = z + 0.5 * f * L[k] * Math.cos(a[k]);
      if (zz < K.ZMIN) return false;
      if (Math.abs(xx) < K.RBASE && zz < K.ZBASE) return false;
    }
    x += L[k] * Math.sin(a[k]);
    z += L[k] * Math.cos(a[k]);
  }
  return true;
}

export function norm180(a) {
  while (a > 180) a -= 360;
  while (a < -180) a += 360;
  return a;
}

// todas las soluciones SEGURAS para (x,y,z) con la punta inclinada phi (hasta 4)
export function todas(x, y, z, phi) {
  const sols = [];
  const rho2 = x * x + y * y;
  if (rho2 <= K.DLAT * K.DLAT) return sols;
  const rabs = Math.sqrt(rho2 - K.DLAT * K.DLAT);
  for (let lado = 0; lado < 2; lado++) {
    const r = lado === 0 ? rabs : -rabs;
    const ph = (lado === 0 ? phi : -phi) * D2R;
    const q0 = norm180((Math.atan2(y, x) - Math.atan2(K.DLAT, r)) * R2D);
    const u = r - K.A0 - K.L3 * Math.sin(ph);
    const v = z - K.H0 - K.L3 * Math.cos(ph);
    const c2 = (u * u + v * v - K.L1 * K.L1 - K.L2 * K.L2) / (2 * K.L1 * K.L2);
    if (c2 > 1 || c2 < -1) continue;
    const beta = Math.atan2(u, v);
    for (let sol = 0; sol < 2; sol++) {
      const a2 = Math.acos(c2) * (sol === 0 ? 1 : -1);
      const a1 = beta - Math.atan2(K.L2 * Math.sin(a2), K.L1 + K.L2 * Math.cos(a2));
      const t = [q0, a1 * R2D, a2 * R2D, 0];
      t[3] = ph * R2D - t[1] - t[2];
      if (seguro(t)) sols.push(t);
    }
  }
  return sols;
}

// que tan lejos de los limites esta una postura (mas chico = mas centrado)
export function costo(t) {
  let c = 0;
  for (let i = 1; i < 4; i++) c = Math.max(c, Math.abs(t[i]));
  return c;
}

export function salto(a, b) {
  let s = 0;
  for (let i = 0; i < 4; i++) s = Math.max(s, Math.abs(a[i] - b[i]));
  return s;
}

export function phiDe(t) {
  const a1 = t[1] * D2R, a12 = (t[1] + t[2]) * D2R, a123 = (t[1] + t[2] + t[3]) * D2R;
  const r = K.A0 + K.L1 * Math.sin(a1) + K.L2 * Math.sin(a12) + K.L3 * Math.sin(a123);
  const s = t[1] + t[2] + t[3];
  return r >= 0 ? s : -s;
}

// para ir a un punto: la solucion mas centrada (phi de -180 a 180 en pasos de 3)
export function ikCentrado(x, y, z) {
  let mejor = 1e9, res = null;
  for (let k = -60; k <= 60; k++) {
    const phi = 3 * k;
    for (const s of todas(x, y, z, phi)) {
      const c = costo(s);
      if (c < mejor) { mejor = c; res = { q: s, phi }; }
    }
  }
  return res;
}

// el movimiento en linea recta de juntas de qa a qb no pasa por posturas inseguras
export function caminoSeguro(qa, qb, n = 20) {
  for (let k = 0; k <= n; k++) {
    const f = k / n, t = [0, 0, 0, 0];
    for (let i = 0; i < 4; i++) t[i] = qa[i] + (qb[i] - qa[i]) * f;
    if (!seguro(t)) return false;
  }
  return true;
}

// alcanzable desde alguna postura segura
export function alcanzable(p) { return ikCentrado(p[0], p[1], p[2]) !== null; }
