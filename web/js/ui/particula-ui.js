// Modo «Partícula libre». Modulo independiente: se registra como modo en el selector de la barra
// superior (ui/modos.js) y usa el enganche generico de reanudar (E.reanudar con seguir()); no cambia nada
// de lo demas. Con robot se maneja con la barra de arriba: ▶ inicia, ⏸ frena, ▶ reanuda, ■ PARO.
// Sin robot: «▶ Simular» (abajo) la simula EN VIVO, igual que con el robot (ver abajo).
// Sus ajustes estan en la pestaña Crear, que en este modo se llama «Partícula» (seccion #secParticula). En este
// modo no se muestran la pestaña Programa ni los trazos del programa en la vista 3D: solo la zona y la estela del
// recorrido actual, para no confundir lo que se inventa (partícula) con lo que se repite (programa).
// Para quitarlo: borrar este archivo, nucleo/particula.js, robot/tray-vivo.js, su bloque en index.html,
// CONFIG.particula y sus dos lineas en app.js.
//
// Con robot: la punta deambula en vivo; cada punto se genera cuando el Arduino lo pide (tray en vivo).
//   - El recorrido queda como «Último recorrido» (en memoria); se guarda en Programa solo con su boton.
//   - Frenar (⏸ de la barra) o PARO: el ultimo recorrido se recorta a lo que el brazo recorrio de verdad
//     y el ▶ de la barra ofrece reanudar: sigue deambulando desde donde quedo y suma al mismo recorrido.
//   - Duracion cumplida: termina; no queda nada para reanudar.
// Simulacion (sin robot), EN VIVO como con el robot: no hay recorrido hecho de antemano. Mientras «▶ Simular»
// avanza, se van inventando los puntos que hacen falta (unos segundos por delante, como la cola del Arduino) y
// se pasan por el simulador del firmware. La barra de tiempo solo muestra el avance (no se puede adelantar).
// Misma duracion que en vivo: al cumplirse deja de inventar puntos, recorre los que ya tenia y vuelve a home;
// con duracion 0 sigue hasta pausarla. Pausa y ▶ siguen el mismo recorrido; empezar de nuevo = recorrido
// nuevo. Tambien queda como «Último recorrido» (lo recorrido hasta ese momento).
import * as THREE from 'three';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import * as kin from '../nucleo/kin.js';
import { crearParticula, siguiente, enZona } from '../nucleo/particula.js';
import { simularPrograma } from '../nucleo/simulador.js';
import { trayVivo } from '../robot/tray-vivo.js';
import { CONFIG } from '../config.js';
import { E } from './estado.js';
import { $, fmt1, aviso } from './util.js';
import { tarea, actualizarConexion } from './conexion.js';
import { cambio, actualizarCursor } from './programa.js';
import { registrarModo } from './modos.js';
import { pestana } from './pestanas.js';
import { pausa } from './simulacion.js';

// ===== PARAMETROS DE ESTE ARCHIVO =====
const TAG_ZONA = 'particulaZona';   // capa de la escena 3D
const COLOR_ZONA = 0xb48cff, COLOR_ZONA_MEDIA = 0xffc84a, COLOR_ZONA_MALA = 0xff5a5a;   // alcance >=70 %, 40-70 %, <40 %
const MUESTRAS_ALCANCE = 300;   // puntos de la zona que se prueban para el % alcanzable
// icono del modo en el selector de la barra: un camino al azar con puntos
const ICONO = '<svg viewBox="0 0 24 24"><path d="M5 15c2-6 5 2 7-3s4-5 7-2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="19" cy="10" r="1.8" fill="currentColor"/><circle cx="6" cy="19.5" r="1" fill="currentColor"/><circle cx="10.5" cy="4.5" r="1" fill="currentColor"/><circle cx="17" cy="18" r="1" fill="currentColor"/></svg>';
const MARGEN_INICIO = 0.8;   // si la punta esta mas afuera que esto (enZona), primero va al centro
const MAX_GRABAR = 3000;     // puntos: mas alla deja de sumar al ultimo recorrido (la particula sigue)
const CADA_GRABAR = 4;       // el ultimo recorrido se actualiza cada 4 cuadros de 250 ms (1 s)
const MISMO = 0.5;           // mm: dos puntos mas cerca que esto son el mismo

let corriendo = false, detener = false, t0 = 0, nPuntos = 0, reloj = null, durRun = 0;
let ses = null;      // particula frenada que se puede reanudar: { zona, st, rec, x, restante }
let viva = null;   // simulacion en vivo (sin robot): { zona, st, vel, dur, pts, sim, completa }

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const red = p => p.map(v => Math.round(v * 10) / 10);
// distancia de p al segmento a-b y el punto del segmento mas cercano
function proyectar(p, a, b) {
  const ab = [0, 1, 2].map(j => b[j] - a[j]), L2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2;
  const t = L2 > 1e-9 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1] + (p[2] - a[2]) * ab[2]) / L2)) : 0;
  const c = [0, 1, 2].map(j => a[j] + ab[j] * t);
  return { d: dist(p, c), c };
}
const nombreNuevo = () => { const h = new Date(); return `Recorrido partícula ${String(h.getHours()).padStart(2, '0')}:${String(h.getMinutes()).padStart(2, '0')}`; };
// los puntos de seq hasta donde esta la punta R: el tramo mas cercano (sin pasar de lo mandado) y el punto exacto
function cortarEn(seq, R) {
  let mejor = Infinity, s = seq.length, x = seq[seq.length - 1];
  for (let i = 1; i < seq.length; i++) {
    const { d, c } = proyectar(R, seq[i - 1], seq[i]);
    if (d <= mejor + CONFIG.reanudar.empateTramo) { mejor = Math.min(mejor, d); s = i; x = c; }
  }
  const hecho = seq.slice(0, s);
  x = red(x);
  if (dist(x, hecho[hecho.length - 1]) >= MISMO) hecho.push(x);
  return hecho;
}

// ---------------- ultimo recorrido (simulacion o robot) ----------------
// Lo ultimo que hizo la particula. NO se guarda solo: «Guardar en Programa» lo pasa a Programa como un trazo
// (alli ▶ lo repite exacto). Al empezar otro se reemplaza; si no se habia guardado, se avisa.
//   { origen: 'simulación' | 'robot', puntos(): [[x,y,z],...], guardadoN: cantidad de puntos ya guardados }
let ult = null, tUlt = 0;
function nuevoUltimo(u) {
  if (ult && ult.puntos().length > 1 && ult.guardadoN !== ult.puntos().length) aviso('El recorrido anterior no se guardó.', true, 3000);
  u.guardadoN = 0;
  ult = u;   // el mismo objeto (el robot le va sumando puntos)
  mostrarUltimo(true);
  return ult;
}
function mostrarUltimo(ya = false) {
  if (!ya && performance.now() - tUlt < 250) return;   // como mucho 4 veces por segundo
  tUlt = performance.now();
  const n = ult ? ult.puntos().length : 0, guardado = ult && n > 1 && ult.guardadoN === n;
  $('partUltimo').textContent = !ult ? 'Todavía no hay recorrido.'
    : `${ult.origen} · ${n} puntos${guardado ? ' · guardado en Programa' : ''}`;
  $('btnPartGuardar').disabled = n < 2 || guardado;
}
function guardarUltimo() {
  if (!ult) return;
  const pts = ult.puntos().map(red);
  if (pts.length < 2) { aviso('Todavía no hay recorrido para guardar.', true); return; }
  const nombre = `${nombreNuevo()} (${ult.origen})`;
  cambio(() => { E.prog.trazos.push({ nombre, origen: 'particula', puntos: pts }); });
  ult.guardadoN = pts.length;
  mostrarUltimo(true);
  aviso(`Guardado en Programa («${nombre}»). Para repetirlo exacto: modo Programa → ▶`, true, 5000);
}
// frenada pedida: el ⏸ de la barra o PARO (E.detenerPrograma, ui/ejecucion.js)
const frenada = () => detener || E.detenerPrograma;

// En el panel el tamaño se escribe como medida total por eje (de punta a punta = 2 x semieje);
// por dentro (generador, zona 3D, guardado) se sigue usando el semieje.
const TAM = ['partEx', 'partEy', 'partEz'];
const limitarSemi = v => Math.min(CONFIG.particula.semiejeMax, Math.max(CONFIG.particula.semiejeMin, v));
function leerZona() {
  return {
    centro: ['partCx', 'partCy', 'partCz'].map(id => +$(id).value),
    semiejes: TAM.map(id => limitarSemi((+$(id).value || 0) / 2)),
  };
}
// al salir de un campo de tamaño: si quedo fuera de rango se ajusta al limite y se avisa
function ajustarTamano(e) {
  const P = CONFIG.particula, min = 2 * P.semiejeMin, max = 2 * P.semiejeMax;
  const v = +e.target.value, ok = Math.min(max, Math.max(min, Math.round(v) || min));
  const lbl = $('lblTamAjuste');
  if (ok !== v) {
    e.target.value = ok;
    lbl.textContent = `Ajustado a ${ok} mm (${ok === max ? 'máximo' : 'mínimo'}).`;
    lbl.hidden = false; clearTimeout(ajustarTamano.t);
    ajustarTamano.t = setTimeout(() => { lbl.hidden = true; }, 3000);
    mostrarZona();
  }
}

// ---------------- dibujo en la vista 3D ----------------
// La zona es un solo objeto (esfera de radio 1 escalada a los semiejes) que se reutiliza. Tiene sus propias
// flechas de arrastre (no las del cursor de Programa, que editan puntos): «Mover» cambia el centro y «Tamaño»
// los semiejes. Los numeros del panel y la zona 3D se sincronizan en los dos sentidos.
let zonaObj = null, tcZona = null, modoArrastre = 'translate', tAlc = 0;
const zonaVisible = () => E.modo === 'particula' && $('chkPartZona').checked && $('p-crear').classList.contains('activa');
// las flechas solo con la zona visible y nada en marcha (la zona vale para el proximo recorrido)
const arrastrable = () => zonaVisible() && !E.ocupado && !E.rep.activa;
function mostrarZona() {
  const esc = E.escena;
  if (!zonaObj) {
    zonaObj = new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.SphereGeometry(1, 20, 10)),
      new THREE.LineBasicMaterial({ color: COLOR_ZONA, transparent: true, opacity: 0.35 }));
    esc.agregarExtra(zonaObj, TAG_ZONA);
    tcZona = new TransformControls(esc.camera, esc.renderer.domElement);
    tcZona.setSize(0.8);
    tcZona.addEventListener('dragging-changed', e => { esc.controls.enabled = !e.value; if (!e.value) { guardarZona(); calcularAlcance(); } });
    tcZona.addEventListener('objectChange', alArrastrarZona);
    tcZona.attach(zonaObj);
    esc.scene.add(tcZona.getHelper());
  }
  const z = leerZona();
  zonaObj.scale.set(...z.semiejes);
  zonaObj.position.set(...z.centro);
  zonaObj.visible = zonaVisible();
  actualizarArrastre();
  clearTimeout(tAlc); tAlc = setTimeout(calcularAlcance, 250);
}
function actualizarArrastre() {
  if (!tcZona) return;
  const on = arrastrable();
  tcZona.enabled = on;
  tcZona.getHelper().visible = on;
  tcZona.setMode(modoArrastre);
}
// arrastrando en 3D: limites y numeros del panel
function alArrastrarZona() {
  const P = CONFIG.particula;
  for (const k of ['x', 'y', 'z']) zonaObj.scale[k] = Math.min(P.semiejeMax, Math.max(P.semiejeMin, Math.abs(zonaObj.scale[k])));
  const r1 = v => Math.round(v);
  ['partCx', 'partCy', 'partCz'].forEach((id, i) => { $(id).value = r1(zonaObj.position.getComponent(i)); });
  TAM.forEach((id, i) => { $(id).value = r1(2 * zonaObj.scale.getComponent(i)); });
}
function cambiarModoArrastre(m) {
  modoArrastre = m;
  $('btnZonaMover').classList.toggle('primario', m === 'translate');
  $('btnZonaTam').classList.toggle('primario', m === 'scale');
  actualizarArrastre();
}

// ---- cuanto de la zona alcanza el brazo: se prueban puntos repartidos en el elipsoide ----
// (siempre los mismos, para que el % no salte). La particula solo usa la parte alcanzable.
const MUESTRA = (() => {
  const pts = []; let a = 0.5;
  for (let i = 0; pts.length < MUESTRAS_ALCANCE; i++) {
    a = (a * 9301 + 49297) % 233280; const x = a / 233280 * 2 - 1;
    a = (a * 9301 + 49297) % 233280; const y = a / 233280 * 2 - 1;
    a = (a * 9301 + 49297) % 233280; const z = a / 233280 * 2 - 1;
    if (x * x + y * y + z * z <= 1) pts.push([x, y, z]);
  }
  return pts;
})();
function calcularAlcance() {
  if (!zonaObj || E.modo !== 'particula') return;
  const z = leerZona();
  let ok = 0;
  for (const [x, y, w] of MUESTRA) if (kin.ikCentrado(z.centro[0] + x * z.semiejes[0], z.centro[1] + y * z.semiejes[1], z.centro[2] + w * z.semiejes[2])) ok++;
  const pct = Math.round(100 * ok / MUESTRA.length);
  const centroOk = !!kin.ikCentrado(...z.centro);
  zonaObj.material.color.setHex(!centroOk || pct < 40 ? COLOR_ZONA_MALA : pct < 70 ? COLOR_ZONA_MEDIA : COLOR_ZONA);
  zonaObj.material.opacity = pct < 70 ? 0.6 : 0.35;
  $('lblZona').textContent = !centroOk ? 'El centro de la zona está fuera del alcance del brazo: no se puede usar.'
    : `Zona: ${pct} % alcanzable${pct < 40 ? ' · la partícula se va a trabar seguido: achícala o acércala' : pct < 70 ? ' · la partícula solo usa la parte alcanzable' : ''}.`;
  $('lblZona').className = 'nota' + (!centroOk || pct < 40 ? ' mal' : '');
}

// ---- guardar la zona y la duracion en el navegador ----
function guardarZona() {
  const z = leerZona();
  localStorage.setItem(CONFIG.guardado.particula, JSON.stringify({ centro: z.centro, semiejes: z.semiejes, duracion: +$('partDur').value }));
}
function ponerZona(centro, semiejes) {
  ['partCx', 'partCy', 'partCz'].forEach((id, i) => { $(id).value = centro[i]; });
  TAM.forEach((id, i) => { $(id).value = Math.round(2 * semiejes[i]); });
}

// ---------------- simulacion en vivo (sin robot): la reproduce «▶ Simular» ----------------
const DT = 0.02;                       // s por cuadro del simulador
// se simula ~2 s por delante de lo que se muestra, de a ~1 s de puntos: al cumplirse la duracion quedan
// ~2-3 s por recorrer, como la cola del Arduino. (Al agregar puntos solo cambian los ultimos ~1,5 s del
// trazo simulado, asi que lo ya mostrado no cambia.)
const ADELANTE = Math.round(2 / DT);
const primerLed = sim => sim.frames.findIndex(f => f.led);
const ultimoLed = sim => { for (let i = sim.frames.length - 1; i >= 0; i--) if (sim.frames[i].led) return i; return -1; };

// recorrido nuevo, desde home (el gemelo sin robot arranca ahi) hacia el centro de la zona
function empezarSim() {
  const zona = leerZona();
  const r = kin.ikCentrado(...zona.centro);
  if (!r) { aviso('El centro de la zona está fuera del alcance del brazo.'); viva = null; return false; }
  const vel = +$('vel').value;
  viva = { zona, vel, dur: +$('partDur').value, pts: [zona.centro.slice()], sim: null, completa: false, visto: 0,
    st: crearParticula({ zona, velMm: vel, p0: zona.centro, q0: r.q }) };
  asegurarSim(0);
  const v = viva;
  // lo recorrido hasta el ultimo cuadro mostrado de ESTA corrida (v.visto: no depende del reproductor,
  // que vuelve a 0 al empezar otra)
  nuevoUltimo({ origen: 'simulación', puntos: () => {
    const i = v.visto;
    if (!v.sim || i < primerLed(v.sim)) return v.pts.slice(0, 1);   // todavia yendo a la zona
    if (i >= ultimoLed(v.sim)) return v.pts.slice();               // ya dibujo todo (volviendo a home o terminada)
    const f = v.sim.frames[i];
    return cortarEn(v.pts, kin.fk(f.q));
  } });
  return true;
}
// inventa puntos hasta que la simulacion cubra el cuadro i con margen (como el robot pidiendo con #N)
function asegurarSim(i) {
  const v = viva;
  if (!v) return;
  const lleno = () => v.completa || (v.sim && ultimoLed(v.sim) >= i + ADELANTE);
  while (!lleno()) {
    // duracion cumplida (se mide desde que empieza a dibujar, como en vivo): no se inventan mas puntos
    const t0 = v.sim ? primerLed(v.sim) : -1;
    if (v.dur > 0 && t0 >= 0 && (i - t0) * DT >= v.dur) { v.completa = true; break; }
    const n = Math.max(1, Math.ceil(1 * v.vel / v.st.paso));   // ~1 s de puntos por vez
    for (let k = 0; k < n; k++) {
      const p = v.pts.length < MAX_GRABAR ? siguiente(v.st) : null;
      if (!p) { v.completa = true; break; }
      v.pts.push(p);
    }
    // el simulador del firmware: sale de home, va al centro (ir), deambula (tray) y vuelve a home.
    // Los cuadros ya mostrados no cambian: solo se recalcula lo que esta por delante.
    v.sim = simularPrograma([{ puntos: v.pts }], [0, 0, 0, 0], { velMm: v.vel });
  }
}
function estadoSim(i) {
  const v = viva;
  if (!v || !v.sim) return { texto: '0.0 s · en vivo', frac: 0 };
  v.visto = Math.max(v.visto, Math.min(i, v.sim.frames.length - 1));   // hasta donde se mostro esta corrida
  const t0 = primerLed(v.sim), fin = i >= v.sim.frames.length - 1;
  const dib = t0 >= 0 && i > t0 ? (Math.min(i, ultimoLed(v.sim)) - t0) * DT : 0;   // tiempo dibujando (LED encendido)
  mostrarUltimo(fin);
  if (fin) { estado(`Simulación terminada: ${dib.toFixed(0)} s dibujando, ${v.pts.length - 1} puntos. «▶ Simular» empieza otra.`); return { texto: `${(i * DT).toFixed(1)} s · terminada`, frac: 1 }; }
  const etapa = t0 < 0 || i < t0 ? 'yendo a la zona' : v.completa && v.dur > 0 && dib >= v.dur ? 'terminando' : 'en vivo · recorrido nuevo';
  estado(`Simulando en vivo · ${dib.toFixed(0)} s${v.dur > 0 ? ' de ' + v.dur : ''} · ${v.pts.length - 1} puntos inventados`);
  return { texto: `${(i * DT).toFixed(1)} s · ${etapa}`, frac: v.dur > 0 ? Math.min(1, dib / v.dur) : 0 };
}
function estado(txt) { $('lblPart').textContent = txt; }
function mostrarProgreso() {
  const s = (performance.now() - t0) / 1000, dur = durRun;
  const cola = dur > 0 && s >= dur;   // ya no se generan puntos: el robot recorre los que tiene
  const txt = cola ? `Partícula libre · tiempo cumplido · ${nPuntos} puntos · terminando los últimos…`
    : `Partícula libre · ${s.toFixed(0)} s${dur > 0 ? ' de ' + dur.toFixed(0) : ''} · ${nPuntos} puntos`;
  estado(frenada() ? txt + ' · deteniendo…' : txt);
  $('lblProg').textContent = txt;
  $('barraProg').style.width = (dur > 0 ? Math.min(100, 100 * s / dur) : 100) + '%';
}

// ---------------- en vivo con el robot ----------------
async function enVivo(zona, reanudando = false) {
  const robot = E.robot, vel = +$('vel').value;
  corriendo = true; detener = false; nPuntos = 0;
  E.detenerPrograma = false;
  const previo = reanudando ? ses : null;
  ses = null;
  E.reanudar = null;
  let seq = [], rec = null, base = 0, st, ticks = 0, lleno = false;

  // pasa al ultimo recorrido los puntos mandados que todavia no estan (cada ~1 s)
  const volcar = () => {
    if (!rec || lleno) return;
    const faltan = seq.slice(rec.pts.length - base);
    if (!faltan.length) return;
    if (rec.pts.length + faltan.length > MAX_GRABAR) { aviso(`El recorrido llegó a ${MAX_GRABAR} puntos: no se suman más (la partícula sigue).`, true); lleno = true; return; }
    rec.pts.push(...faltan);
    mostrarUltimo();
  };
  // al frenar: el robot descarta lo que tenia en cola. Se busca donde quedo (tramo mas cercano a la
  // ultima postura @, entre los puntos mandados) y el trazo se corta ahi, con el punto exacto.
  const recortar = () => {
    const hecho = E.robotQ && seq.length > 1 ? cortarEn(seq, kin.fk(E.robotQ)) : seq.slice();
    seq = hecho;
    if (rec && !lleno) rec.pts = rec.pts.slice(0, base).concat(hecho);
    mostrarUltimo(true);
    return hecho[hecho.length - 1];
  };
  const quedaReanudable = (x, st, restante) => {
    ses = { zona, st, rec, x, restante };
    const s = ses;
    E.reanudar = {
      tipo: 'particula', modo: 'particula',
      seguir: () => enVivo(s.zona, true),
      texto: () => 'Partícula libre frenada · ▶ para reanudar',
      dialogo: () => `Se frenó la partícula libre (último recorrido: ${s.rec.pts.length} puntos). «Reanudar» sigue deambulando desde donde está el brazo y suma al mismo recorrido.`,
    };
  };

  try {
    await robot.comando('vel ' + vel);
    pausa();
    let p0, q0, restante;
    if (previo) {
      // reanudar: desde donde quedo; si el brazo se movio (joystick...), primero vuelve ahi sin dibujar
      zona = previo.zona; st = previo.st; restante = previo.restante;
      const aqui = E.robotQ && kin.fk(E.robotQ);
      if (!aqui || dist(aqui, previo.x) > CONFIG.reanudar.distMaxTramo) {
        estado('Volviendo a donde se frenó…'); $('lblProg').textContent = 'Partícula libre: volviendo a donde se frenó…';
        await robot.comando(`ir ${previo.x.map(fmt1).join(' ')}`);
        p0 = previo.x.slice(); q0 = kin.ikCentrado(...p0).q;
      } else { p0 = red(aqui); q0 = E.robotQ; }
      Object.assign(st, { p: p0.slice(), q: q0.slice(), phi: kin.phiDe(q0), intentos: 0 });   // sigue con la misma direccion
      // sigue sumando al mismo ultimo recorrido (si sigue siendo el ultimo y termina donde se freno)
      if (previo.rec && previo.rec === ult && dist(previo.rec.pts[previo.rec.pts.length - 1], previo.x) < MISMO) {
        rec = previo.rec;
        if (dist(p0, previo.x) >= MISMO) rec.pts.push(p0.slice());
      }
    } else {
      E.escena.limpiarEstelas();
      // arranca desde donde esta la punta si ya esta en la zona; si no, primero va al centro (sin dibujar)
      const aqui = E.robotQ && kin.fk(E.robotQ);
      if (aqui && enZona(aqui, zona) <= MARGEN_INICIO) { p0 = red(aqui); q0 = E.robotQ; }
      else {
        estado('Yendo al centro de la zona…'); $('lblProg').textContent = 'Partícula libre: yendo al centro…';
        await robot.comando(`ir ${zona.centro.map(fmt1).join(' ')}`);
        p0 = zona.centro.slice(); q0 = kin.ikCentrado(...zona.centro).q;
      }
      st = crearParticula({ zona, velMm: vel, p0, q0 });
      restante = +$('partDur').value;
    }
    if (frenada()) { estado('Frenada antes de empezar.'); return; }
    if (!rec) {   // recorrido nuevo: reemplaza al ultimo (avisa si no se habia guardado)
      const r = { origen: 'robot', pts: [p0.slice()] };
      r.puntos = () => r.pts;
      rec = nuevoUltimo(r);
    }
    base = rec.pts.length - 1;   // indice de p0 en el recorrido
    seq = [p0.slice()];

    durRun = restante;
    t0 = performance.now();
    reloj = setInterval(() => { mostrarProgreso(); if (++ticks % CADA_GRABAR === 0) volcar(); }, 250);
    const r = await trayVivo(robot, {
      siguiente: () => siguiente(st),
      debeTerminar: () => frenada() || (durRun > 0 && (performance.now() - t0) / 1000 >= durRun),
      onPunto: (p, n) => { nPuntos = n; seq.push(p); },
    });
    const s = (performance.now() - t0) / 1000;
    if (r.fin === 'ok') {   // duracion cumplida (o se atasco): recorrio todo lo mandado
      volcar();
      mostrarUltimo(true);
      estado(`Terminada: ${s.toFixed(0)} s, ${r.puntos} puntos. «Guardar en Programa» la guarda como trazo.`);
      aviso('Partícula libre terminada.', true);
    } else if (r.fin === 'frenado') {
      const x = recortar();
      quedaReanudable(x, st, durRun > 0 ? Math.max(1, durRun - s) : 0);
      estado(`Frenada: ${s.toFixed(0)} s · último recorrido con ${rec.pts.length} puntos. ▶ (arriba) para reanudar.`);
      aviso('Partícula libre frenada: ▶ para reanudar.', true);
    } else {
      recortar();
      estado(`El robot no alcanzó un punto y paró (${s.toFixed(0)} s, ${r.puntos} puntos).`);
      aviso('Partícula libre: el robot no alcanzó un punto y paró.');
    }
  } catch (err) {
    // PARO: el robot responde #FIN paro y #ERR; no es una falla: se recorta y se puede reanudar
    if (err.lineas?.some(l => l === '#FIN paro') && st) {
      const s = (performance.now() - t0) / 1000;
      const x = recortar();
      quedaReanudable(x, st, durRun > 0 ? Math.max(1, durRun - s) : 0);
      estado(`Detenida con PARO · último recorrido con ${rec.pts.length} puntos. ▶ (arriba) para reanudar.`);
      return;
    }
    if (frenada() && !st) { estado('Frenada antes de empezar.'); return; }   // ⏸ mientras iba a la zona
    estado('Detenida: ' + err.message);
    throw err;   // tarea() lo muestra
  } finally {
    clearInterval(reloj); reloj = null; corriendo = false;
  }
}

// al entrar a este modo: la pestaña Crear pasa a llamarse «Partícula» (la de Programa se oculta por CSS) y la
// vista 3D deja de mostrar los trazos del programa, el cursor y la postura fantasma; al salir, todo vuelve
function vistaModo(on) {
  const esc = E.escena;
  document.querySelector('#pestanas button[data-p="crear"]').textContent = on ? 'Partícula' : 'Crear';
  esc.capaTray.visible = !on;
  esc.cursor.visible = !on;
  esc.tc.getHelper().visible = !on;
  esc.tc.enabled = !on;
  if (on) esc.mostrarFantasma(null);
  else actualizarCursor(esc.posCursor(), false);   // vuelve la postura fantasma, si estaba activada
}

// ▶ de la barra en este modo (desde cero): solo con el robot conectado
function iniciar() {
  if (E.ocupado) return;
  const zona = leerZona();
  if (!kin.ikCentrado(...zona.centro)) { aviso('El centro de la zona está fuera del alcance del brazo.'); return; }
  if (!E.robot.conectado) return;   // sin robot se prueba con «▶ Simular» (abajo)
  tarea(() => enVivo(zona));
}

// ---------------- recorridos guardados: lista solo para ver ----------------
// Los trazos de Programa que salieron de la particula (marca «origen», o por el nombre en los guardados
// antes de la marca). Sin editar ni mostrar en 3D: se ejecutan y editan en modo Programa. ✕ lo borra
// de Programa (con Ctrl+Z se recupera, como al borrar en Programa).
const esDeParticula = tz => tz.origen === 'particula' || /^Recorrido partícula/.test(tz.nombre || '');
const largoTrazo = p => p.reduce((s, q, i) => i ? s + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1], q[2] - p[i - 1][2]) : 0, 0);
let firmaGuardados = null;
function mostrarGuardados() {
  const lista = (E.prog?.trazos || []).filter(esDeParticula);
  const firma = JSON.stringify(lista.map(t => [t.nombre, t.puntos.length]));
  if (firma === firmaGuardados) return;      // solo se redibuja si cambio algo en Programa
  firmaGuardados = firma;
  const div = $('listaPartGuardados');
  div.innerHTML = '';
  $('lblGuardadosN').textContent = lista.length ? `(${lista.length})` : '';
  $('notaPartGuardados').textContent = lista.length ? 'Para ejecutarlos o editarlos: modo Programa.' : 'Todavía no guardaste recorridos.';
  for (const tz of lista.slice().reverse()) {        // el mas nuevo arriba
    const el = document.createElement('div');
    el.className = 'trazo solo-vista';
    const nom = document.createElement('div');
    nom.className = 'nombre';
    nom.textContent = tz.nombre || 'Recorrido';
    const det = document.createElement('small');
    det.textContent = `${tz.puntos.length} puntos · ${Math.round(largoTrazo(tz.puntos))} mm`;
    const borrar = document.createElement('button');
    borrar.textContent = '✕';
    borrar.title = 'Eliminar (también de Programa)';
    borrar.addEventListener('click', () => {
      const i = E.prog.trazos.indexOf(tz);
      if (i < 0) return;
      cambio(() => { E.prog.trazos.splice(i, 1); E.sel = { trazo: -1, punto: -1 }; });
      aviso(`Eliminado «${tz.nombre}» (también de Programa). Ctrl+Z lo recupera.`, true, 4000);
      mostrarGuardados();
    });
    nom.appendChild(det); el.append(nom, borrar); div.appendChild(el);
  }
}
function iniciarGuardados() {
  mostrarGuardados();
  setInterval(mostrarGuardados, 500);        // sigue a Programa (guardar, renombrar, borrar, abrir) sin tocar programa.js
}

// ---------------- ayuda: el icono «i» abre un modal con las instrucciones ----------------
function iniciarAyuda() {
  const m = $('modalPartAyuda');
  const cerrar = () => { m.hidden = true; };
  $('btnPartAyuda').addEventListener('click', () => { m.hidden = false; $('btnPartAyudaCerrar').focus(); });
  $('btnPartAyudaCerrar').addEventListener('click', cerrar);
  m.addEventListener('click', e => { if (e.target === m) cerrar(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') cerrar(); });   // Esc sigue siendo PARO (app.js): solo se cierra ademas
}

export function iniciarParticula() {
  const P = CONFIG.particula;
  // zona y duracion: las guardadas en el navegador, o las de config.js
  let g = null;
  try { g = JSON.parse(localStorage.getItem(CONFIG.guardado.particula)); } catch {}
  ponerZona(g?.centro || P.centro, g?.semiejes || P.semiejes);
  $('partDur').value = g?.duracion ?? P.duracion;
  TAM.forEach(id => { $(id).min = 2 * P.semiejeMin; $(id).max = 2 * P.semiejeMax; $(id).addEventListener('change', ajustarTamano); });
  $('lblTamRango').textContent = `de ${2 * P.semiejeMin} a ${2 * P.semiejeMax} mm por eje`;
  ['partCx', 'partCy', 'partCz', 'partEx', 'partEy', 'partEz'].forEach(id => $(id).addEventListener('input', mostrarZona));
  ['partCx', 'partCy', 'partCz', 'partEx', 'partEy', 'partEz', 'partDur'].forEach(id => $(id).addEventListener('change', guardarZona));
  $('btnZonaMover').addEventListener('click', () => cambiarModoArrastre('translate'));
  $('btnZonaTam').addEventListener('click', () => cambiarModoArrastre('scale'));
  $('btnZonaDef').addEventListener('click', () => { ponerZona(P.centro, P.semiejes); guardarZona(); mostrarZona(); });
  cambiarModoArrastre('translate');
  setInterval(actualizarArrastre, 300);   // las flechas se ocultan mientras simula o el robot trabaja
  $('chkPartZona').addEventListener('change', mostrarZona);
  $('btnPartGuardar').addEventListener('click', guardarUltimo);
  iniciarGuardados();
  iniciarAyuda();
  mostrarUltimo(true);
  // la zona se ve solo con la pestaña Crear abierta (se observa la pestaña, sin tocar pestanas.js)
  new MutationObserver(mostrarZona).observe($('p-crear'), { attributes: true, attributeFilter: ['class'] });
  registrarModo('particula', {
    nombre: 'Partícula libre', icono: ICONO, orden: 2, ejecutar: iniciar,
    titulo: 'Iniciar partícula libre (recorrido nuevo al azar)',   // el ▶ de la barra en este modo
    simulacion: () => viva?.sim || null,   // lo que reproduce «▶ Simular» en este modo
    simVivo: { empezar: empezarSim, asegurar: asegurarSim, estado: estadoSim },   // en vivo, como con el robot
    alCambiar: on => { vistaModo(on); if (on) pestana('crear'); mostrarZona(); },
  });
  estado('Sin robot: «▶ Simular» (abajo) la simula en vivo. Con el robot conectado: ▶ (arriba) deambula en vivo. Cada inicio es un recorrido nuevo.');
}
