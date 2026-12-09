// Pestaña Registro: lo que dice el robot (lo escribe util.js › log) y una linea para mandarle comandos.
import { E } from './estado.js';
import { $, log } from './util.js';
import { olvidarFrenado } from './ejecucion.js';

export function iniciarRegistro() {
  $('btnCmd').onclick = async () => {
    const c = $('cmd').value.trim();
    if (!c) return;
    log('> ' + c, 'tx');
    $('cmd').value = '';
    if (/^(home|soltar)\b/i.test(c)) olvidarFrenado();   // escrito a mano: igual que los botones
    try { await E.robot.enviar(c); } catch (err) { log(err.message, 'err'); }
  };
  $('cmd').onkeydown = e => { if (e.key === 'Enter') $('btnCmd').click(); };
}
