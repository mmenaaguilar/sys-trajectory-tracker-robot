// Conexion USB con el Arduino (Web Serial, solo Chrome o Edge) y protocolo de EstacionBrazo.ino.
// Los baudios y los tiempos de espera son configuracion general: config.js › serie.
import { CONFIG } from '../config.js';

export class Robot {
  constructor({ onLinea, onAngulos, onEvento, onDesconexion }) {
    this.onLinea = onLinea; this.onAngulos = onAngulos; this.onEvento = onEvento; this.onDesconexion = onDesconexion;
    this.port = null; this.writer = null; this.esperas = []; this.trayActiva = null;
    this.ocupado = false;
  }
  static disponible() { return 'serial' in navigator; }
  get conectado() { return !!this.port; }

  async conectar() {
    const port = await navigator.serial.requestPort();
    await port.open({ baudRate: CONFIG.serie.baudios });
    this.port = port;
    const enc = new TextEncoderStream();
    this.cierreEscritura = enc.readable.pipeTo(port.writable);
    this.writer = enc.writable.getWriter();
    const dec = new TextDecoderStream();
    this.cierreLectura = port.readable.pipeTo(dec.writable).catch(() => {});
    this.reader = dec.readable.getReader();
    this._leer();
    // al abrir el puerto el Uno se reinicia: esperar a que diga #LISTO
    try { await this.esperarLinea(l => l === '#LISTO', CONFIG.serie.esperaListo); } catch { /* ya estaba encendido */ }
    await this.comando('info', CONFIG.serie.esperaInfo);
  }

  async desconectar() {
    try { await this.reader?.cancel(); await this.cierreLectura; } catch {}
    try { this.writer?.close(); await this.cierreEscritura; } catch {}
    try { await this.port?.close(); } catch {}
    this.port = null;
  }

  async _leer() {
    let buf = '';
    try {
      while (true) {
        const { value, done } = await this.reader.read();
        if (done) break;
        buf += value;
        let i;
        while ((i = buf.indexOf('\n')) >= 0) {
          const l = buf.slice(0, i).replace(/\r$/, '');
          buf = buf.slice(i + 1);
          this._linea(l);
        }
      }
    } catch (e) { /* puerto cerrado o desenchufado */ }
    this.port = null;
    this.onDesconexion?.();
  }

  _linea(l) {
    if (l.startsWith('@')) {
      const v = l.slice(1).trim().split(/\s+/).map(Number);
      if (v.length === 4 && v.every(Number.isFinite)) this.onAngulos?.(v.map(x => x / 10));
      return;
    }
    this.onLinea?.(l);
    if (l.startsWith('#')) {
      const [tipo, ...arg] = l.slice(1).split(/\s+/);
      if (tipo === 'N' && this.trayActiva) this.trayActiva.pedir(+arg[0]);
      this.onEvento?.(tipo, arg, l);
    }
    for (const w of [...this.esperas]) {
      w.lineas.push(l);
      if (w.fn(l)) { this.esperas.splice(this.esperas.indexOf(w), 1); clearTimeout(w.to); w.ok(w.lineas); }
    }
  }

  esperarLinea(fn, ms) {
    return new Promise((ok, mal) => {
      const w = { fn, ok, lineas: [] };
      if (ms) w.to = setTimeout(() => { this.esperas.splice(this.esperas.indexOf(w), 1); mal(new Error('El robot no respondio')); }, ms);
      this.esperas.push(w);
    });
  }

  async enviar(linea) {
    if (!this.writer) throw new Error('Robot no conectado');
    await this.writer.write(linea + '\n');
  }

  // envia un comando y espera #OK / #ERR. Devuelve las lineas recibidas mientras tanto.
  async comando(linea, ms = 0) {
    const p = this.esperarLinea(l => l === '#OK' || l === '#ERR', ms);
    await this.enviar(linea);
    const lineas = await p;
    if (lineas[lineas.length - 1] === '#ERR') {
      const e = new Error(lineas.filter(x => !x.startsWith('#')).slice(-1)[0] || 'El robot rechazo: ' + linea);
      e.lineas = lineas;
      throw e;
    }
    return lineas;
  }

  // traza la lista de puntos con 'tray' (los pide el robot de a pocos)
  async tray(puntos, onProgreso) {
    let i = 0;
    const fmt = v => (Math.round(v * 10) / 10).toString();
    this.trayActiva = {
      pedir: async (k) => {
        let s = '';
        for (let n = 0; n < k; n++) {
          if (i < puntos.length) { const p = puntos[i++]; s += `p ${fmt(p[0])} ${fmt(p[1])} ${fmt(p[2])}\n`; }
          else { s += 'fin\n'; break; }
        }
        onProgreso?.(i, puntos.length);
        await this.writer.write(s);
      },
    };
    try {
      const lineas = await this.comando('tray');
      // frenado suave: el robot responde #OK, pero el programa no debe seguir con el trazo siguiente
      const fin = lineas.find(l => l.startsWith('#FIN'));
      if (fin && fin !== '#FIN ok') { const e = new Error('Programa frenado.'); e.lineas = lineas; throw e; }
      return lineas;
    } finally { this.trayActiva = null; }
  }

  // PARO: se manda directo, sin esperar nada
  async parar() { if (this.writer) await this.writer.write('x\n'); }
  // frenar suave (cualquier texto que no sea 'x')
  async frenar() { if (this.writer) await this.writer.write('alto\n'); }
}
