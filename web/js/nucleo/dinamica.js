// Modelo dinamico M(q) q'' + C(q,q') q' + G(q) = tau: copia de doc/evidence/dinamica_4gdl.py
// con los parametros de parametros_robot.py (masas y centros de masa sacados del CAD). Unidades SI.
import { K } from './kin.js';

// ===== PARAMETROS DE ESTE ARCHIVO =====
// Copia de doc/evidence/parametros_robot.py: masas (kg), centros de masa (m) e inercias
// (kg·m²) de cada eslabon, sacados del CAD; y el torque de bloqueo del SG90.

export const TAU_BLOQUEO = 1.8 * 9.81 / 100;   // SG90: 1,8 kg*cm = 0,177 N*m
const MASA = [0.02481, 0.01877, 0.01817, 0.01318];
const COM = [[-0.00512, 0.00474, 0.00281], [-0.01327, 0, 0.00680], [-0.01205, 0, 0.00672], [-0.05204, -0.00003, 0.00412]];
const INERCIA = [
  [[4.766e-06, 4.661e-08, 9.999e-09], [4.661e-08, 7.329e-06, 3.240e-07], [9.999e-09, 3.240e-07, 4.496e-06]],
  [[3.111e-06, 0, 7.385e-07], [0, 8.616e-06, 0], [7.385e-07, 0, 6.158e-06]],
  [[2.590e-06, 0, 4.015e-07], [0, 7.163e-06, 0], [4.015e-07, 0, 5.203e-06]],
  [[1.998e-06, 3.376e-09, 1.052e-06], [3.376e-09, 7.806e-06, 0], [1.052e-06, 0, 6.362e-06]]];
const GV = [0, 0, -9.81];

function dh() {   // a, alpha, d, offset (m, rad)
  return [[K.A0 / 1000, -Math.PI / 2, K.H0 / 1000, 0], [K.L1 / 1000, 0, K.DLAT / 1000, -Math.PI / 2],
    [K.L2 / 1000, 0, 0, 0], [K.L3 / 1000, 0, 0, 0]];
}

const mul4 = (A, B) => A.map((r, i) => [0, 1, 2, 3].map(j => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j] + r[3] * B[3][j]));
function A(a, al, d, th) {
  const ca = Math.cos(al), sa = Math.sin(al), ct = Math.cos(th), st = Math.sin(th);
  return [[ct, -st * ca, st * sa, a * ct], [st, ct * ca, -ct * sa, a * st], [0, sa, ca, d], [0, 0, 0, 1]];
}
function marcos(q) {
  const T = [[[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]]];
  dh().forEach(([a, al, d, off], i) => T.push(mul4(T[i], A(a, al, d, q[i] + off))));
  return T;
}
const cross = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
const rot = T => [0, 1, 2].map(i => [T[i][0], T[i][1], T[i][2]]);
const pos = T => [T[0][3], T[1][3], T[2][3]];
const mv3 = (M, v) => M.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
const mm3 = (A, B) => A.map(r => [0, 1, 2].map(j => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
const tr3 = A => [0, 1, 2].map(i => [A[0][i], A[1][i], A[2][i]]);

function cuerpos(q) {
  const T = marcos(q);
  const z = T.slice(0, 4).map(Ti => [Ti[0][2], Ti[1][2], Ti[2][2]]);
  const o = T.slice(0, 4).map(pos);
  const out = [];
  for (let i = 0; i < 4; i++) {
    const R = rot(T[i + 1]), p = pos(T[i + 1]);
    const rc = mv3(R, COM[i]);
    const pc = [p[0] + rc[0], p[1] + rc[1], p[2] + rc[2]];
    const Jv = [0, 1, 2].map(() => [0, 0, 0, 0]), Jw = [0, 1, 2].map(() => [0, 0, 0, 0]);
    for (let j = 0; j <= i; j++) {
      const c = cross(z[j], [pc[0] - o[j][0], pc[1] - o[j][1], pc[2] - o[j][2]]);
      for (let k = 0; k < 3; k++) { Jv[k][j] = c[k]; Jw[k][j] = z[j][k]; }
    }
    out.push({ m: MASA[i], I: mm3(mm3(R, INERCIA[i]), tr3(R)), Jv, Jw });
  }
  return out;
}

export function M(q) {
  const Mq = [0, 1, 2, 3].map(() => [0, 0, 0, 0]);
  for (const { m, I, Jv, Jw } of cuerpos(q)) {
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) {
      let s = 0;
      for (let k = 0; k < 3; k++) s += m * Jv[k][a] * Jv[k][b];
      for (let k = 0; k < 3; k++) for (let l = 0; l < 3; l++) s += Jw[k][a] * I[k][l] * Jw[l][b];
      Mq[a][b] += s;
    }
  }
  return Mq;
}

export function G(q) {
  const g = [0, 0, 0, 0];
  for (const { m, Jv } of cuerpos(q))
    for (let a = 0; a < 4; a++) g[a] -= Jv[0][a] * m * GV[0] + Jv[1][a] * m * GV[1] + Jv[2][a] * m * GV[2];
  return g;
}

export function Cqd(q, qd, h = 1e-5) {   // C(q,q') q'
  const dM = [];
  for (let k = 0; k < 4; k++) {
    const qp = q.slice(), qm = q.slice();
    qp[k] += h; qm[k] -= h;
    const Mp = M(qp), Mm = M(qm);
    dM.push(Mp.map((r, i) => r.map((v, j) => (v - Mm[i][j]) / (2 * h))));
  }
  const out = [0, 0, 0, 0];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    let c = 0;
    for (let k = 0; k < 4; k++) c += 0.5 * (dM[k][i][j] + dM[j][i][k] - dM[i][j][k]) * qd[k];
    out[i] += c * qd[j];
  }
  return out;
}

export function tau(q, qd, qdd) {
  const Mq = M(q), c = Cqd(q, qd), g = G(q);
  return [0, 1, 2, 3].map(i => Mq[i].reduce((s, v, j) => s + v * qdd[j], 0) + c[i] + g[i]);
}

// torques a lo largo de cuadros {t, q (grados)} cada dt: velocidades y aceleraciones por diferencias
export function torques(frames, dt) {
  const n = frames.length, R = Math.PI / 180, out = [];
  const qr = frames.map(f => f.q.map(v => v * R));
  for (let i = 0; i < n; i++) {
    const a = qr[Math.max(0, i - 1)], b = qr[i], c = qr[Math.min(n - 1, i + 1)];
    const qd = b.map((_, j) => (c[j] - a[j]) / (2 * dt));
    const qdd = b.map((_, j) => (c[j] - 2 * b[j] + a[j]) / (dt * dt));
    out.push(tau(b, qd, qdd));
  }
  return out;
}
