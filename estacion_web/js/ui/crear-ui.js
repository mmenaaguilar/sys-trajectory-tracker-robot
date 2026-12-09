// Pestaña Crear: plano de trabajo, figuras, logo SVG, borde de una pieza STL y dibujo a mano.
// Tambien la "zona alcanzable" de la vista 3D. La geometria (figuras, SVG, borde) esta en nucleo/crear.js.
import * as THREE from 'three';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import * as kin from '../nucleo/kin.js';
import * as crear from '../nucleo/crear.js';
import { E } from './estado.js';
import { $, aviso } from './util.js';
import { cambio } from './programa.js';

// ===== PARAMETROS DE ESTE ARCHIVO =====
const PX = 4;                      // px por mm del lienzo de dibujo: cubre 180 x 135 mm
const PLANO_W = 180, PLANO_H = 135;   // mm: rectangulo amarillo del plano de trabajo

const planoActual = () => ({ plano: $('plano').value, centro: ['pcx', 'pcy', 'pcz'].map(i => +$(i).value) });

export function mostrarPlano(on) {
  E.escena.limpiarExtra('plano');
  if (!on || E.modo !== 'programa') return;   // el plano de trabajo es de las herramientas del modo Programa
  const { plano, centro } = planoActual();
  const W = PLANO_W, H = PLANO_H;
  const pts = [[-W / 2, -H / 2], [W / 2, -H / 2], [W / 2, H / 2], [-W / 2, H / 2], [-W / 2, -H / 2]].map(([u, v]) => new THREE.Vector3(...crear.aPlano(plano, centro, u, v)));
  const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xffc84a, transparent: true, opacity: 0.8 }));
  E.escena.agregarExtra(l, 'plano');
}

// agrega uno o varios trazos al programa (redondeados a 0.1 mm) y los deja seleccionados
export function agregarTrazos(lista, nombre, extra) {
  cambio(() => {
    if (extra) extra();
    lista.forEach((pts, k) => E.prog.trazos.push({ nombre: lista.length > 1 ? `${nombre} ${k + 1}` : nombre, puntos: pts.map(p => p.map(v => Math.round(v * 10) / 10)) }));
    E.sel = { trazo: E.prog.trazos.length - 1, punto: -1 };
  });
  aviso(`Agregado: ${nombre}${lista.length > 1 ? ' (' + lista.length + ' trazos)' : ''}.`, true, 2500);
}

// ---------------- pieza ----------------
let geomPieza = null;
async function cargarPieza() {
  if ($('piezaSel').value === 'ejemplo') geomPieza = await new STLLoader().loadAsync('modelos/marco_parabrisas.stl');
  mostrarPieza();
}
function mostrarPieza() {
  E.escena.limpiarExtra('pieza');
  if (!geomPieza) return;
  const m = new THREE.Mesh(geomPieza, new THREE.MeshStandardMaterial({ color: 0xd98a3a, roughness: 0.6, transparent: true, opacity: 0.9 }));
  m.position.set(+$('pzx').value, +$('pzy').value, 0);
  m.rotation.z = +$('pzr').value * Math.PI / 180;
  E.escena.agregarExtra(m, 'pieza');
}
// si el programa trae la pieza de ejemplo, mostrarla donde estaba (salvo que se haya cargado otro STL)
export async function sincronizarPieza() {
  const pz = E.prog.pieza;
  if (!pz || $('piezaSel').value !== 'ejemplo') return;
  $('pzx').value = pz.x; $('pzy').value = pz.y; $('pzr').value = pz.rot;
  if (!geomPieza) await cargarPieza(); else mostrarPieza();
}

// ---------------- dibujo a mano ----------------
let lienzo = null, ctx = null;
let dib = [], dibActual = null, fondoDib = null;
function uvDe(e) {
  const r = lienzo.getBoundingClientRect();
  return [((e.clientX - r.left) * lienzo.width / r.width - lienzo.width / 2) / PX, (lienzo.height / 2 - (e.clientY - r.top) * lienzo.height / r.height) / PX];
}
function pintarDibujo() {
  ctx.putImageData(fondoDib, 0, 0);
  ctx.strokeStyle = '#6fe3ff'; ctx.lineWidth = 2.5; ctx.lineJoin = ctx.lineCap = 'round';
  for (const t of [...dib, dibActual].filter(Boolean)) {
    ctx.beginPath();
    t.forEach(([u, v], i) => { const x = lienzo.width / 2 + u * PX, y = lienzo.height / 2 - v * PX; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
    ctx.stroke();
  }
}
function abrirLienzo() {
  const { plano, centro } = planoActual();
  $('modalDibujo').hidden = false;
  $('lblDibujo').textContent = ` plano ${plano}, centro (${centro.join(', ')}) mm · cuadrícula de 10 mm`;
  ctx.fillStyle = '#0e1115'; ctx.fillRect(0, 0, lienzo.width, lienzo.height);
  // zona alcanzable, en celdas de 5 mm
  ctx.fillStyle = '#16384a';
  for (let u = -90; u < 90; u += 5) for (let v = -67.5; v < 67.5; v += 5) {
    const p = crear.aPlano(plano, centro, u + 2.5, v + 2.5);
    if (kin.ikCentrado(p[0], p[1], p[2])) ctx.fillRect(lienzo.width / 2 + u * PX, lienzo.height / 2 - (v + 5) * PX, 5 * PX + 0.5, 5 * PX + 0.5);
  }
  ctx.strokeStyle = '#ffffff12'; ctx.lineWidth = 1;
  for (let u = -90; u <= 90; u += 10) { ctx.beginPath(); ctx.moveTo(lienzo.width / 2 + u * PX, 0); ctx.lineTo(lienzo.width / 2 + u * PX, lienzo.height); ctx.stroke(); }
  for (let v = -60; v <= 60; v += 10) { ctx.beginPath(); ctx.moveTo(0, lienzo.height / 2 - v * PX); ctx.lineTo(lienzo.width, lienzo.height / 2 - v * PX); ctx.stroke(); }
  ctx.fillStyle = '#9aa4b1'; ctx.font = '12px system-ui';
  ctx.fillText(plano === 'vertical' ? 'arriba = +z · derecha = izquierda del robot (+y), visto de frente' : 'arriba = adelante (+x) · derecha = derecha del robot (−y)', 10, 18);
  fondoDib = ctx.getImageData(0, 0, lienzo.width, lienzo.height);
  dib = [];
  pintarDibujo();
}

// ---------------- zona alcanzable (vista 3D) ----------------
let zonaObj = null;
function zonaAlcanzable() {
  if (!$('chkZona').checked) { if (zonaObj) zonaObj.visible = false; return; }
  if (zonaObj) { zonaObj.visible = true; return; }
  aviso('Calculando la zona alcanzable…', true, 2500);
  const S = 10, xs = [], ys = [], zs = [];
  for (let x = -70; x <= 200; x += S) xs.push(x);
  for (let y = -200; y <= 200; y += S) ys.push(y);
  for (let z = 15; z <= 250; z += S) zs.push(z);
  const ok = new Uint8Array(xs.length * ys.length * zs.length);
  const id = (i, j, k) => (i * ys.length + j) * zs.length + k;
  let n = 0;
  const total = ok.length;
  const trozo = () => {
    const fin = Math.min(total, n + 1500);
    for (; n < fin; n++) {
      const k = n % zs.length, j = Math.floor(n / zs.length) % ys.length, i = Math.floor(n / (zs.length * ys.length));
      ok[n] = kin.ikCentrado(xs[i], ys[j], zs[k]) ? 1 : 0;
    }
    if (n < total) { setTimeout(trozo, 0); return; }
    // solo la "cascara": puntos alcanzables con algun vecino no alcanzable
    const pts = [];
    for (let i = 0; i < xs.length; i++) for (let j = 0; j < ys.length; j++) for (let k = 0; k < zs.length; k++) {
      if (!ok[id(i, j, k)]) continue;
      const vec = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
      if (vec.some(([a, b, c]) => { const I = i + a, J = j + b, Kk = k + c; return I < 0 || J < 0 || Kk < 0 || I >= xs.length || J >= ys.length || Kk >= zs.length || !ok[id(I, J, Kk)]; }))
        pts.push(new THREE.Vector3(xs[i], ys[j], zs[k]));
    }
    zonaObj = new THREE.Points(new THREE.BufferGeometry().setFromPoints(pts), new THREE.PointsMaterial({ color: 0x3fa9c9, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0.45 }));
    E.escena.agregarExtra(zonaObj, 'zona');
    zonaObj.visible = $('chkZona').checked;
  };
  trozo();
}

export function iniciarCrear() {
  ['plano', 'pcx', 'pcy', 'pcz'].forEach(id => $(id).oninput = () => mostrarPlano(true));
  crear.FIGURAS.forEach(f => $('figTipo').add(new Option(f[0].toUpperCase() + f.slice(1), f)));

  $('btnFigura').onclick = () => {
    const { plano, centro } = planoActual();
    const tipo = $('figTipo').value;
    agregarTrazos([crear.figura(tipo, { plano, centro, tam: +$('figTam').value, vueltas: +$('figVueltas').value })], $('figTipo').selectedOptions[0].text);
  };
  $('btnSVG').onclick = () => $('fileSVG').click();
  $('fileSVG').onchange = async e => {
    const f = e.target.files[0];
    if (!f) return;
    try { agregarTrazos(crear.svgATrazos(await f.text(), { ...planoActual(), ancho: +$('svgAncho').value }), f.name.replace(/\.svg$/i, '')); }
    catch (err) { aviso(err.message); }
    e.target.value = '';
  };

  // pieza
  $('piezaSel').onchange = () => { if ($('piezaSel').value === 'archivo') $('fileSTL').click(); else cargarPieza(); };
  $('fileSTL').onchange = async e => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      geomPieza = new STLLoader().parse(await f.arrayBuffer());
      geomPieza.computeBoundingBox();
      const b = geomPieza.boundingBox;   // apoyar en la mesa y centrar en x, y
      geomPieza.translate(-(b.min.x + b.max.x) / 2, -(b.min.y + b.max.y) / 2, -b.min.z);
      mostrarPieza();
    } catch (err) { aviso('No se pudo leer el STL: ' + err.message); }
  };
  ['pzx', 'pzy', 'pzr'].forEach(id => $(id).oninput = mostrarPieza);
  $('btnPieza').onclick = async () => {
    if (!geomPieza) await cargarPieza();
    try {
      const r = crear.bordeSuperior(geomPieza, { x: +$('pzx').value, y: +$('pzy').value, rot: +$('pzr').value, altura: +$('pzh').value, modo: $('pzModo').value });
      // la pieza de ejemplo queda guardada con el programa (posicion y giro) para volver a mostrarla
      const ej = $('piezaSel').value === 'ejemplo';
      agregarTrazos([r.puntos], 'Borde de la pieza', () => { if (ej) E.prog.pieza = { x: +$('pzx').value, y: +$('pzy').value, rot: +$('pzr').value }; });
    } catch (err) { aviso(err.message); }
  };

  // dibujo a mano
  lienzo = $('lienzo'); ctx = lienzo.getContext('2d');
  $('btnDibujar').onclick = abrirLienzo;
  lienzo.onpointerdown = e => { lienzo.setPointerCapture(e.pointerId); dibActual = [uvDe(e)]; };
  lienzo.onpointermove = e => {
    if (!dibActual) return;
    const p = uvDe(e), a = dibActual[dibActual.length - 1];
    if (Math.hypot(p[0] - a[0], p[1] - a[1]) > 0.6) { dibActual.push(p); pintarDibujo(); }
  };
  lienzo.onpointerup = () => { if (dibActual && dibActual.length > 1) dib.push(dibActual); dibActual = null; pintarDibujo(); };
  $('btnDibLimpiar').onclick = () => { dib = []; pintarDibujo(); };
  $('btnDibDeshacer').onclick = () => { dib.pop(); pintarDibujo(); };
  $('btnDibCancelar').onclick = () => { $('modalDibujo').hidden = true; };
  $('btnDibAgregar').onclick = () => {
    const { plano, centro } = planoActual();
    $('modalDibujo').hidden = true;
    if (!dib.length) return;
    agregarTrazos(dib.map(t => crear.remuestrear(crear.simplificar(t, 0.5).map(([u, v]) => crear.aPlano(plano, centro, u, v)), 6)), 'Dibujo');
  };

  // zona alcanzable
  $('chkZona').onchange = zonaAlcanzable;
}
