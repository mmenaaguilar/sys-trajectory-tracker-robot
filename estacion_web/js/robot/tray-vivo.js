// 'tray' en vivo: como Robot.tray (robot/serie.js), pero los puntos no vienen de una lista: se generan
// en el momento en que el Arduino los pide (#N k). Asi una trayectoria puede ser infinita y decidirse
// sobre la marcha (particula libre). No modifica serie.js: usa su mismo enganche de pedidos
// (robot.trayActiva, que serie.js llama al recibir #N) y su misma escritura.
//
//   siguiente()      -> [x, y, z] o null (null = no hay mas: se manda 'fin')
//   debeTerminar()   -> true para mandar 'fin' en el proximo pedido (el robot termina lo que tiene y para)
//   onPunto(p, n)    -> aviso por cada punto mandado
// Devuelve { fin: 'ok' | 'frenado' | 'error', puntos }. PARO hace que el robot responda #ERR: eso llega
// como excepcion, igual que en Robot.tray.

const fmt = v => (Math.round(v * 10) / 10).toString();

export async function trayVivo(robot, { siguiente, debeTerminar = () => false, onPunto }) {
  let n = 0, terminado = false;
  robot.trayActiva = {
    pedir: async (k) => {
      let s = '';
      for (let i = 0; i < k; i++) {
        const p = terminado || debeTerminar() ? null : siguiente();
        if (!p) { terminado = true; s += 'fin\n'; break; }
        n++;
        onPunto?.(p, n);
        s += `p ${fmt(p[0])} ${fmt(p[1])} ${fmt(p[2])}\n`;
      }
      await robot.writer.write(s);
    },
  };
  try {
    const lineas = await robot.comando('tray');
    const f = lineas.find(l => l.startsWith('#FIN'));
    return { fin: f ? f.slice(5).trim() : 'ok', puntos: n, lineas };
  } finally { robot.trayActiva = null; }
}
