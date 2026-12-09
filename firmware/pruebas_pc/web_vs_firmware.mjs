// Prueba de extremo a extremo: serie.js (la web) <-> EstacionBrazo.ino (simulado en la PC, reloj real).
// Ejecuta la misma secuencia que el boton "Ejecutar en el robot" con corazon + borde de la pieza.
import { plugin } from 'bun';
const WEB = new URL('../../estacion_web', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');   // la web, relativa a esta carpeta
plugin({
  name: 'importmap',
  setup(b) {
    b.onResolve({ filter: /^three\/addons\// }, a => ({ path: WEB + '/vendor/addons/' + a.path.slice('three/addons/'.length) }));
    b.onResolve({ filter: /^three$/ }, () => ({ path: WEB + '/vendor/three.module.min.js' }));
  },
});
const { Robot } = await import(WEB + '/js/robot/serie.js');
const crear = await import(WEB + '/js/nucleo/crear.js');
const kin = await import(WEB + '/js/nucleo/kin.js');
const { simularPrograma } = await import(WEB + '/js/nucleo/simulador.js');
const THREE = await import(WEB + '/vendor/three.module.min.js');
const { STLLoader } = await import(WEB + '/vendor/addons/loaders/STLLoader.js');

const modo = process.argv[2] || 'completo';   // completo | paro | frenar
const proc = Bun.spawn([import.meta.dir + '/sim.exe', '--vivo'], { stdin: 'pipe', stdout: 'pipe', stderr: 'inherit' });
const port = {
  async open() {},
  readable: proc.stdout,
  writable: new WritableStream({ write(c) { proc.stdin.write(c); proc.stdin.flush(); } }),
  async close() { proc.kill(); },
};
Object.defineProperty(globalThis.navigator, 'serial', { value: { requestPort: async () => port }, configurable: true });

const tele = [], eventos = [];
const t0 = performance.now();
const ahora = () => ((performance.now() - t0) / 1000).toFixed(2);
const robot = new Robot({
  onLinea: l => { if (l.startsWith('#') && !l.startsWith('#N')) eventos.push(`${ahora()} ${l}`); },
  onAngulos: q => tele.push({ t: performance.now() / 1000, q }),
  onEvento: () => {},
});

// programa: corazon (como el de la web) + borde de la pieza de ejemplo
const corazon = crear.figura('corazon', { plano: 'vertical', centro: [130, 0, 130], tam: 80 });
const stl = new STLLoader().parse((await Bun.file(WEB + '/modelos/marco_parabrisas.stl').arrayBuffer()));
const borde = crear.bordeSuperior(stl, { x: 145, y: 0, rot: 90, altura: 10, modo: 'centro' }).puntos;
const trazos = [corazon, borde].map(t => t.map(p => p.map(v => Math.round(v * 10) / 10)));
const sim = simularPrograma(trazos.map(puntos => ({ puntos })), [0, 0, 0, 0], {});
console.log(`simulacion JS: ${sim.duracion.toFixed(1)} s, problemas: ${sim.problemas.length}`);

const fmt1 = v => (Math.round(v * 10) / 10).toString();
await robot.conectar();
console.log(`conectado en ${ahora()} s`);
const tIni = performance.now();
if (modo === 'paro') setTimeout(() => { console.log(`${ahora()} >> PARO`); robot.parar(); }, 9000);
if (modo === 'frenar') setTimeout(() => { console.log(`${ahora()} >> frenar`); robot.frenar(); }, 9000);
let resultado = 'ok';
if (modo === 'consola') {   // como 'Guardar trazo en el robot' + 'Reproducir' + 'Frenar suave'
  try {
    const pts = corazon.filter((_, i) => i % 4 === 0).slice(0, -1);
    await robot.comando('borrar');
    for (const p of pts) await robot.comando(`agregar ${p.map(fmt1).join(' ')}`);
    const l = await robot.comando('prog');
    console.log(`${ahora()} guardados ${pts.length} puntos; robot dice: ${l.find(x => x.startsWith('#PROG'))}`);
    setTimeout(() => { console.log(`${ahora()} >> frenar`); robot.frenar(); }, 20000);
    await robot.comando('repro');
  } catch (e) { resultado = 'error: ' + e.message; }
  console.log(`resultado: ${resultado}`);
  console.log('eventos:\n  ' + eventos.filter(e => !e.includes('#OK')).join('\n  '));
  const fin = kin.fk(tele[tele.length - 1].q);
  console.log(`ultima postura: ${tele[tele.length - 1].q.join(' ')} -> punta z ${fin[2].toFixed(1)} (home = 244)`);
  proc.kill(); process.exit(0);
}
try {
  await robot.comando('vel 30');
  for (const tz of trazos) {
    const p = tz[0];
    await robot.comando(`ir ${fmt1(p[0])} ${fmt1(p[1])} ${fmt1(p[2])}`);
    await robot.tray(tz.slice(1));
  }
  await robot.comando('home');
} catch (e) { resultado = 'error: ' + e.message; }
const dur = (performance.now() - tIni) / 1000;
console.log(`resultado: ${resultado} · duracion real ${dur.toFixed(1)} s (simulacion JS ${sim.duracion.toFixed(1)} s)`);
console.log('eventos:\n  ' + eventos.join('\n  '));

// error de seguimiento: distancia de cada punta (telemetria) a la polilinea del programa, solo mientras traza
function distPoli(p, pts) {
  let dm = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], ab = [0, 1, 2].map(j => b[j] - a[j]), L = ab.reduce((s, v) => s + v * v, 0);
    let t = L ? [0, 1, 2].reduce((s, j) => s + (p[j] - a[j]) * ab[j], 0) / L : 0;
    t = Math.max(0, Math.min(1, t));
    dm = Math.min(dm, Math.hypot(...[0, 1, 2].map(j => p[j] - a[j] - t * ab[j])));
  }
  return dm;
}
const fks = tele.map(m => kin.fk(m.q));
for (const [k, tz] of trazos.entries()) {
  const ds = fks.map(p => distPoli(p, tz)).filter(d => d < 15);   // muestras sobre este trazo
  ds.sort((a, b) => a - b);
  console.log(`trazo ${k + 1}: ${ds.length} muestras de telemetria cerca, error mediana ${ds[ds.length >> 1]?.toFixed(2)} mm, p95 ${ds[Math.floor(ds.length * 0.95)]?.toFixed(2)} mm`);
}
const qmax = tele.reduce((m, x) => Math.max(m, ...x.q.map(Math.abs)), 0);
console.log(`telemetria: ${tele.length} muestras, |q| max ${qmax.toFixed(1)} grados, posturas inseguras: ${tele.filter(m => !kin.seguro(m.q)).length}`);
await robot.desconectar();
proc.kill();
process.exit(0);
