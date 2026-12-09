// Grafica de lineas en canvas: un eje, leyenda, etiqueta directa al final de cada serie,
// lineas de referencia, cursor con tooltip al pasar el mouse y marcador de reproduccion.
import { CONFIG } from '../config.js';

export const COLORES = CONFIG.juntas.colores;   // base, hombro, codo, muneca (configuracion general)
// ===== PARAMETROS DE ESTE ARCHIVO =====
const TXT = '#efefef', TXT2 = '#9c9c9c', GRID = '#303030', SUP = '#191919';   // texto, texto tenue, grilla, fondo

export class Grafica {
  constructor(contenedor, { unidad, series, refs = [], simetrica = false, decimales = 1 }) {
    this.unidad = unidad; this.series = series; this.refs = refs; this.simetrica = simetrica; this.dec = decimales;
    this.div = contenedor;
    contenedor.classList.add('grafica');
    const ley = document.createElement('div');
    ley.className = 'leyenda';
    ley.innerHTML = series.map((s, i) => `<span><i style="background:${s.color || COLORES[i]}"></i>${s.nombre}</span>`).join('')
      + refs.map(r => `<span><i class="ref"></i>${r.etiqueta}</span>`).join('');
    contenedor.appendChild(ley);
    this.cv = document.createElement('canvas');
    contenedor.appendChild(this.cv);
    this.tip = document.createElement('div');
    this.tip.className = 'tooltip';
    contenedor.appendChild(this.tip);
    this.t = []; this.y = []; this.marca = null; this.hover = null;
    this.cv.addEventListener('mousemove', e => {
      const r = this.cv.getBoundingClientRect();
      this.hover = e.clientX - r.left;
      this.dibujar();
    });
    this.cv.addEventListener('mouseleave', () => { this.hover = null; this.tip.style.display = 'none'; this.dibujar(); });
    new ResizeObserver(() => this.dibujar()).observe(this.cv);
  }

  datos(t, ys) { this.t = t; this.y = ys; this.dibujar(); }
  marcar(t) { this.marca = t; this.dibujar(); }

  dibujar() {
    const cv = this.cv, dpr = window.devicePixelRatio || 1;
    const W = cv.clientWidth, H = cv.clientHeight;
    if (!W || !H) return;
    cv.width = W * dpr; cv.height = H * dpr;
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = SUP; g.fillRect(0, 0, W, H);
    const m = { l: 44, r: 62, t: 8, b: 20 };
    const n = this.t.length;
    g.font = '11px system-ui, sans-serif';
    if (!n) { g.fillStyle = TXT2; g.fillText('Simula el programa para ver la grafica', m.l, H / 2); return; }
    let lo = Infinity, hi = -Infinity;
    for (const s of this.y) for (const v of s) { if (v < lo) lo = v; if (v > hi) hi = v; }
    for (const r of this.refs) { lo = Math.min(lo, r.valor); hi = Math.max(hi, r.valor); }
    if (this.simetrica) { const a = Math.max(Math.abs(lo), Math.abs(hi)); lo = -a; hi = a; }
    if (hi - lo < 1e-9) { hi += 1; lo -= 1; }
    const pad = (hi - lo) * 0.06; lo -= pad; hi += pad;
    const t0 = this.t[0], t1 = this.t[n - 1] || 1;
    const X = t => m.l + (t - t0) / (t1 - t0 || 1) * (W - m.l - m.r);
    const Y = v => m.t + (hi - v) / (hi - lo) * (H - m.t - m.b);
    // grilla y ejes (recesivos)
    const paso = niceStep((hi - lo) / 4);
    g.strokeStyle = GRID; g.lineWidth = 1; g.fillStyle = TXT2; g.textAlign = 'right'; g.textBaseline = 'middle';
    for (let v = Math.ceil(lo / paso) * paso; v <= hi; v += paso) {
      g.beginPath(); g.moveTo(m.l, Y(v) + 0.5); g.lineTo(W - m.r, Y(v) + 0.5); g.stroke();
      g.fillText(fmt(v, paso), m.l - 6, Y(v));
    }
    g.textAlign = 'center'; g.textBaseline = 'top';
    const pt = niceStep((t1 - t0) / 6);
    for (let t = Math.ceil(t0 / pt) * pt; t <= t1; t += pt) g.fillText(fmt(t, pt) + ' s', X(t), H - m.b + 4);
    g.save(); g.textAlign = 'left'; g.textBaseline = 'top'; g.fillText(this.unidad, 4, 0); g.restore();
    // referencias
    for (const r of this.refs) {
      g.setLineDash([5, 4]); g.strokeStyle = '#8a8a8a'; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(m.l, Y(r.valor)); g.lineTo(W - m.r, Y(r.valor)); g.stroke(); g.setLineDash([]);
      g.fillStyle = TXT2; g.textAlign = 'left'; g.textBaseline = 'bottom'; g.fillText(r.etiqueta, m.l + 4, Y(r.valor) - 2);
    }
    // series (2 px) y etiqueta directa al final
    const paso2 = Math.max(1, Math.floor(n / (W * 1.5)));
    this.series.forEach((s, k) => {
      const col = s.color || COLORES[k];
      g.strokeStyle = col; g.lineWidth = 2; g.lineJoin = 'round';
      g.beginPath();
      for (let i = 0; i < n; i += paso2) { const x = X(this.t[i]), y = Y(this.y[k][i]); i ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.stroke();
    });
    // etiquetas directas sin encimarse
    const fin = this.series.map((s, k) => ({ k, y: Y(this.y[k][n - 1]) })).sort((a, b) => a.y - b.y);
    for (let i = 1; i < fin.length; i++) if (fin[i].y - fin[i - 1].y < 12) fin[i].y = fin[i - 1].y + 12;
    g.textAlign = 'left'; g.textBaseline = 'middle';
    for (const f of fin) {
      g.fillStyle = this.series[f.k].color || COLORES[f.k];
      g.fillRect(W - m.r + 5, f.y - 1, 6, 2);
      g.fillStyle = TXT; g.fillText(this.series[f.k].nombre, W - m.r + 14, f.y);
    }
    // marcador de reproduccion
    if (this.marca != null && this.marca >= t0 && this.marca <= t1) {
      g.strokeStyle = '#ffffff55'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(X(this.marca), m.t); g.lineTo(X(this.marca), H - m.b); g.stroke();
    }
    // cursor + tooltip
    if (this.hover != null && this.hover >= m.l && this.hover <= W - m.r) {
      const t = t0 + (this.hover - m.l) / (W - m.l - m.r) * (t1 - t0);
      let i = Math.round((t - t0) / (t1 - t0) * (n - 1));
      i = Math.max(0, Math.min(n - 1, i));
      g.strokeStyle = '#cfcfcf'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(X(this.t[i]) + 0.5, m.t); g.lineTo(X(this.t[i]) + 0.5, H - m.b); g.stroke();
      this.series.forEach((s, k) => {
        g.fillStyle = SUP; g.beginPath(); g.arc(X(this.t[i]), Y(this.y[k][i]), 5, 0, 7); g.fill();
        g.fillStyle = s.color || COLORES[k]; g.beginPath(); g.arc(X(this.t[i]), Y(this.y[k][i]), 3.5, 0, 7); g.fill();
      });
      this.tip.innerHTML = `<b>${this.t[i].toFixed(2)} s</b>` + this.series.map((s, k) =>
        `<div><i style="background:${s.color || COLORES[k]}"></i>${s.nombre}<span>${this.y[k][i].toFixed(this.dec)} ${this.unidad}</span></div>`).join('');
      this.tip.style.display = 'block';
      const x = X(this.t[i]);
      this.tip.style.left = (x > W / 2 ? x - this.tip.offsetWidth - 12 : x + 12) + 'px';
      this.tip.style.top = '24px';
    }
  }
}

function niceStep(x) {
  const e = Math.pow(10, Math.floor(Math.log10(x || 1))), f = x / e;
  return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * e;
}
function fmt(v, paso) { const d = paso >= 1 ? 0 : Math.min(3, Math.ceil(-Math.log10(paso))); return (Math.abs(v) < 1e-9 ? 0 : v).toFixed(d); }
