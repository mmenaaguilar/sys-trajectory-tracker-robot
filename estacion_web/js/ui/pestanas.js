// Pestañas del panel derecho: Programa, Crear, Configuración, Registro.
import { mostrarPlano } from './crear-ui.js';
import { alMostrarConfig } from './simulacion.js';

export function pestana(n) {
  document.querySelectorAll('#pestanas button').forEach(b => b.classList.toggle('activa', b.dataset.p === n));
  document.querySelectorAll('.panel').forEach(p => p.classList.toggle('activa', p.id === 'p-' + n));
  mostrarPlano(n === 'crear');           // el plano de trabajo solo se ve en Crear
  if (n === 'config') alMostrarConfig(); // las graficas de Análisis necesitan el panel visible
}

export function iniciarPestanas() {
  document.querySelectorAll('#pestanas button').forEach(b => b.onclick = () => pestana(b.dataset.p));
}
