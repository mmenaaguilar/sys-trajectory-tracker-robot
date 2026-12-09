// Simulador del firmware: reproduce cuadro a cuadro (20 ms) lo que hace EstacionBrazo.ino con
// 'ir', 'home' y 'tray': mismo generador de puntos, misma busqueda de phi, misma curva de Hermite,
// mismas rampas. Asi la simulacion de la web es lo que despues hace el robot.
import * as kin from './kin.js';
import { CONFIG } from '../config.js';

// ===== PARAMETROS DE ESTE ARCHIVO =====
// Copia de las constantes de EstacionBrazo.ino: si se cambian alla, se cambian aqui.
// velMm (velocidad inicial de la punta) es configuracion general: viene de config.js.
export const P = {
  velMm: CONFIG.movimiento.velDefecto, W_MAX: 40, W_REPOS: 40, RAMPA: 1.2, PASO: 8, SALTO_MAX: 15,
  PHI_PASO: 1, PHI_PRED: 3, COSTO_LIM: 70,   // eleccion de phi: la postura que menos mueve las juntas
  NB: 12, DT: 0.02,
  T_IK: 1.0,   // el Uno tarda ~1 s en calcular la postura de 'ir' (ikCentrado)
};
const HOME = [0, 0, 0, 0];

// movimiento quintico en juntas, todas llegan a la vez
function moverSuave(st, dest) {
  const ini = st.q.slice();
  let maxd = 0;
  for (let j = 0; j < 4; j++) maxd = Math.max(maxd, Math.abs(dest[j] - ini[j]));
  if (maxd < 0.05) return;
  const T = Math.max(0.4, 1.875 * maxd / P.W_REPOS);
  for (let t = 0; ; t += P.DT) {
    const s = Math.min(1, t / T);
    const b = s * s * s * (10 - 15 * s + 6 * s * s);
    const r = ini.map((v, j) => v + (dest[j] - v) * b);
    st.q = r;
    st.empujar(r, false);
    if (s >= 1) break;
  }
}

function irPostura(st, dest) {
  if (!kin.seguro(dest)) return 'Postura no segura';
  if (!kin.caminoSeguro(st.q, dest)) {
    if (!kin.caminoSeguro(st.q, HOME) || !kin.caminoSeguro(HOME, dest)) return 'No hay camino seguro';
    moverSuave(st, HOME);
  }
  moverSuave(st, dest);
  return null;
}

function esperar(st, seg) {
  for (let t = 0; t < seg; t += P.DT) st.empujar(st.q.slice(), false);
}

export function irPunto(st, p) {
  esperar(st, P.T_IK);
  const s = kin.ikCentrado(p[0], p[1], p[2]);
  if (!s) return 'Punto fuera de alcance';
  return irPostura(st, s.q);
}

export function home(st) { return irPostura(st, HOME); }

// recorrido suave por la lista de puntos (comando 'tray'). Devuelve null o el error, con
// st.fallo = { indice, punto } si un punto no se alcanza.
export function tray(st, puntos) {
  const NB = P.NB;
  const nodos = [];
  let iSeg = 0, fi = 0;
  const gp = kin.fk(st.q);
  let gphi = kin.phiDe(st.q), gdphi = 0;
  let terminado = false, fallo = null;
  // generador (igual que trabajarGenerador() del firmware, ver el comentario de alla)
  let buscando = false, pc = null, ultimoDelTramo = false, kPhi = 0, kMax = 3,
    centroPhi = 0, pasoPhi = 1, respaldo = null,
    anchoPhi = false, hayMejor = false, mejorC = 1e9, mejorQ = null, mejorPhi = 0;

  const tangente = (k) => {
    const a = nodos[k - 1], b = nodos[k], c = nodos[k + 1];
    const hl = b.t - a.t, hr = c.t - b.t;
    for (let j = 0; j < 4; j++) {
      const dl = (b.q[j] - a.q[j]) / hl, dr = (c.q[j] - b.q[j]) / hr;
      let m = (c.q[j] - a.q[j]) / (hl + hr);
      if (Math.abs(b.q[j]) > 70) {
        if (dl * dr <= 0) m = 0;
        else { const lim = 3 * Math.min(Math.abs(dl), Math.abs(dr)); m = Math.max(-lim, Math.min(lim, m)); }
      }
      b.m[j] = m;
    }
  };
  const agregarNodo = (qn, dist) => {
    const n = { q: qn.slice(), m: [0, 0, 0, 0], t: 0 };
    if (nodos.length) {
      const p = nodos[nodos.length - 1];
      const h = Math.max(dist / P.velMm, kin.salto(qn, p.q) / P.W_MAX);
      n.t = p.t + Math.max(h, 0.15);
    }
    nodos.push(n);
    if (nodos.length >= 3) tangente(nodos.length - 2);
  };
  const evaluar = (i, tau) => {
    const a = nodos[i], b = nodos[i + 1], h = b.t - a.t;
    const s = Math.max(0, Math.min(1, (tau - a.t) / h)), s2 = s * s, s3 = s2 * s;
    const h00 = 2 * s3 - 3 * s2 + 1, h10 = s3 - 2 * s2 + s, h01 = -2 * s3 + 3 * s2, h11 = s3 - s2;
    return a.q.map((_, j) => h00 * a.q[j] + h10 * h * a.m[j] + h01 * b.q[j] + h11 * h * b.m[j]);
  };
  const elegirCandidato = () => {
    while (true) {
      if (fi >= puntos.length) { terminado = true; return; }
      const w = puntos[fi];
      const d = Math.hypot(w[0] - gp[0], w[1] - gp[1], w[2] - gp[2]);
      if (d < 0.5) { fi++; continue; }
      const n = Math.ceil(d / P.PASO);
      pc = gp.map((v, i) => v + (w[i] - v) / n);
      ultimoDelTramo = n === 1;
      break;
    }
    kMax = 3; kPhi = -kMax; centroPhi = gphi + gdphi; pasoPhi = P.PHI_PASO;
    anchoPhi = false; respaldo = null; hayMejor = false; mejorC = 1e9; buscando = true;
  };
  const trabajar = () => {
    if (terminado || nodos.length >= iSeg + NB) return false;
    if (!buscando) { elegirCandidato(); return buscando || terminado; }
    const qu = nodos[nodos.length - 1].q;
    const phi = centroPhi + pasoPhi * kPhi;
    for (const s of kin.todas(pc[0], pc[1], pc[2], phi)) {
      const sj = kin.salto(s, qu);
      if (sj >= P.SALTO_MAX) continue;
      const c = sj + (kin.costo(s) > P.COSTO_LIM ? 100 : 0);   // la que menos mueve las juntas
      if (c < mejorC) { mejorC = c; hayMejor = true; mejorPhi = phi; mejorQ = s; }
    }
    if (++kPhi <= kMax) return true;
    let ok = hayMejor && kin.caminoSeguro(qu, mejorQ, 4);
    // nada cerca, o solo posturas pegadas al limite: busca en +-45 grados (lo bueno de cerca queda como opcion)
    if ((!ok || mejorC >= 100) && !anchoPhi) {
      anchoPhi = true; kPhi = -15; kMax = 15; centroPhi = gphi; pasoPhi = 3;
      respaldo = ok ? { q: mejorQ, phi: mejorPhi } : null;
      if (!ok) { hayMejor = false; mejorC = 1e9; }
      return true;
    }
    if (!ok && anchoPhi && respaldo) { ok = true; mejorQ = respaldo.q; mejorPhi = respaldo.phi; }
    buscando = false;
    if (!ok) { terminado = true; fallo = { indice: fi, punto: pc.slice() }; return true; }
    const d = Math.hypot(pc[0] - gp[0], pc[1] - gp[1], pc[2] - gp[2]);
    agregarNodo(mejorQ, d);
    if (ultimoDelTramo) fi++;
    gp[0] = pc[0]; gp[1] = pc[1]; gp[2] = pc[2];
    gdphi = Math.max(-P.PHI_PRED, Math.min(P.PHI_PRED, mejorPhi - gphi));
    gphi = mejorPhi;
    return true;
  };

  agregarNodo(st.q, 0);
  let tau = 0, kObj = 0, kLimS = 0, meta = 1, err = null;
  for (let cuadro = 0; cuadro < 100000; cuadro++) {
    kObj += Math.max(-P.RAMPA * P.DT, Math.min(P.RAMPA * P.DT, meta - kObj));
    const ultimo = terminado ? nodos.length - 1 : nodos.length - 2;
    const tMax = ultimo >= 0 ? nodos[ultimo].t : 0;
    const kLim = terminado ? 1 : Math.max(0, Math.min(1, (tMax - tau - 0.3) / 1.2));
    kLimS = kLim > kLimS ? Math.min(kLim, kLimS + P.RAMPA * P.DT) : kLim;
    const k = Math.min(kObj, kLimS);
    tau = Math.min(tau + k * P.DT, tMax);
    while (iSeg + 1 < ultimo && tau > nodos[iSeg + 1].t) iSeg++;
    if (terminado && tau >= tMax) { meta = 0; kObj = 0; }
    if (nodos.length >= 2) {
      const r = evaluar(iSeg, tau);
      if (!kin.seguro(r)) { err = 'Postura no segura'; break; }
      st.q = r;
    }
    st.empujar(st.q.slice(), true);
    if (meta === 0 && kObj <= 0) break;
    while (trabajar()) { /* el Uno lo hace de a poco; aqui se calcula todo de una */ }
  }
  st.fallo = fallo;
  if (fallo) return 'No alcanza el punto ' + fallo.punto.map(v => v.toFixed(0)).join(' ');
  return err;
}

// Ejecuta un programa (lista de trazos: el primer punto se alcanza sin dibujar y el resto se traza)
// y devuelve los cuadros {t, q, led, trazo} y los problemas encontrados.
export function simularPrograma(trazos, qIni = HOME, opciones = {}) {
  Object.assign(P, opciones);
  const frames = [], problemas = [];
  const st = {
    q: qIni.slice(), trazo: -1,
    empujar(q, led) { frames.push({ t: frames.length * P.DT, q, led, trazo: this.trazo }); },
  };
  st.empujar(st.q.slice(), false);
  trazos.forEach((tz, i) => {
    st.trazo = i;
    if (!tz.puntos.length) return;
    const e1 = irPunto(st, tz.puntos[0]);
    if (e1) { problemas.push({ trazo: i, indice: 0, msg: e1 }); return; }
    if (tz.puntos.length < 2) return;
    const e2 = tray(st, tz.puntos.slice(1));
    if (e2) problemas.push({ trazo: i, indice: st.fallo ? st.fallo.indice + 1 : -1, punto: st.fallo && st.fallo.punto, msg: e2 });
  });
  st.trazo = -1;
  home(st);
  return { frames, problemas, duracion: frames.length * P.DT };
}
