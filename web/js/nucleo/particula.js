// Particula libre: la punta deambula al azar dentro de un elipsoide frente al robot. Es la logica de
// firmware/anteriores/ParticulaLibre (probada en el robot), pero corre en la web: aqui solo se decide el
// siguiente punto; el Arduino lo recorre con 'tray' como cualquier trazo. Sin pantalla.
//
// Cada punto se valida antes de devolverlo: tiene que estar dentro de la zona y el brazo tiene que poder
// llegar desde la postura anterior sin saltos (como lo pide el firmware), revisando cada tramo de 8 mm.
import * as kin from './kin.js';

// ===== PARAMETROS DE ESTE ARCHIVO =====
const SALTO_MAX = 15;   // grados: ningun servo puede saltar mas que esto entre puntos (= firmware SALTO_MAX)
const SUBPASO = 8;      // mm: el firmware parte cada tramo en pasos de a lo sumo 8 mm (= firmware PASO)
const PHI_BUSCA = 15;   // la inclinacion de la punta se busca en +-15 pasos de 3 grados (+-45, como el firmware)
const MAX_INTENTOS = 300;   // candidatos por punto antes de darse por atascado

const azar = () => Math.random() * 2 - 1;
function normalizar(v) {
  const n = Math.hypot(v[0], v[1], v[2]);
  if (n < 1e-6) return [1, 0, 0];
  return v.map(c => c / n);
}

// < 1 dentro del elipsoide
export function enZona(p, zona) {
  let s = 0;
  for (let i = 0; i < 3; i++) { const d = (p[i] - zona.centro[i]) / zona.semiejes[i]; s += d * d; }
  return s;
}

// paso y giro segun la velocidad (igual que ParticulaLibre): mas rapido = pasos mas largos
export function parametros(velMm) {
  const paso = Math.max(8, Math.min(16, velMm * 0.5));
  return { paso, giro: 0.35 * paso / 8 };
}

// una postura para p cerca de la anterior (sin saltos y con camino seguro), o null
function postura(p, q0, phi0) {
  let mejor = null, mc = Infinity;
  for (let k = -PHI_BUSCA; k <= PHI_BUSCA; k++) {
    const phi = phi0 + 3 * k;
    for (const s of kin.todas(p[0], p[1], p[2], phi)) {
      const sj = kin.salto(s, q0);
      if (sj >= SALTO_MAX) continue;
      if (sj < mc) { mc = sj; mejor = { q: s, phi }; }
    }
  }
  if (mejor && !kin.caminoSeguro(q0, mejor.q, 4)) return null;
  return mejor;
}

// estado inicial: desde la punta p0 con la postura q0
export function crearParticula({ zona, velMm, p0, q0 }) {
  const { paso, giro } = parametros(velMm);
  return { zona, paso, giro, p: p0.slice(), d: normalizar([azar(), azar(), azar()]), q: q0.slice(), phi: kin.phiDe(q0), intentos: 0 };
}

// el siguiente punto [x, y, z] (mm, redondeado a 0.1), o null si se atasco
export function siguiente(st) {
  const { zona, paso, giro } = st;
  for (let n = 0; n < MAX_INTENTOS; n++) {
    const c = normalizar([0, 1, 2].map(i => zona.centro[i] - st.p[i]));
    let dc;
    if (st.intentos === 0) dc = st.d.map(v => v + giro * azar());                                   // casi derecho, con un pequeño giro
    else if (st.intentos < 12) dc = st.d.map((v, i) => v + 0.25 * st.intentos * (azar() + c[i]));  // otra direccion, hacia el centro
    else { dc = st.d.map(v => -v + 0.3 * azar()); st.intentos = 1; }                                // atascado: media vuelta
    const e = enZona(st.p, zona);   // cerca del borde: lo empuja de a poco hacia adentro
    if (e > 0.5) dc = dc.map((v, i) => v + 1.5 * (e - 0.5) * c[i]);
    dc = normalizar(dc);
    const pc = st.p.map((v, i) => Math.round((v + paso * dc[i]) * 10) / 10);
    if (enZona(pc, zona) > 1) { st.intentos++; continue; }
    // el brazo tiene que poder seguir la recta hasta pc, en tramos de 8 mm como el firmware
    const m = Math.ceil(paso / SUBPASO);
    let q = st.q, phi = st.phi, ok = true;
    for (let k = 1; k <= m && ok; k++) {
      const pk = st.p.map((v, i) => v + (pc[i] - v) * k / m);
      const r = postura(pk, q, phi);
      if (r) { q = r.q; phi = r.phi; } else ok = false;
    }
    if (!ok) { st.intentos++; continue; }
    st.p = pc; st.d = dc; st.q = q; st.phi = phi; st.intentos = 0;
    return pc;
  }
  return null;
}
