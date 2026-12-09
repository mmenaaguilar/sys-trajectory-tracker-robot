"""Calibracion de los potenciometros y error de seguimiento del hombro y del codo.

Calibracion de dos puntos con las mismas referencias de la calibracion de los servos:
q = 0 grados (eslabon alineado, verificado con escuadra) y q = +90 grados.

Uso:  python analisis_experimental.py registro.csv ADC0_h ADC90_h ADC0_c ADC90_c
"""
import sys
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt


def calibrar(adc, adc0, adc90):
    """Recta de dos puntos: q = 0 en adc0 y q = 90 en adc90."""
    return (np.asarray(adc, float) - adc0) * 90.0 / (adc90 - adc0)


def errores(q_ref, q_med):
    e = np.asarray(q_ref) - np.asarray(q_med)
    return e, float(np.sqrt(np.mean(e ** 2))), float(np.max(np.abs(e)))


def graficar(t, q_ref, q_med, titulo, archivo):
    e = q_ref - q_med
    fig, ax = plt.subplots(2, 1, figsize=(7, 5.2), sharex=True)
    ax[0].plot(t, q_ref, label='Referencia'); ax[0].plot(t, q_med, label='Medida')
    ax[0].set_ylabel('Ángulo q (°)'); ax[0].legend(); ax[0].grid(alpha=0.3); ax[0].set_title(titulo)
    ax[1].plot(t, e, color='tab:red'); ax[1].set_ylabel('Error (°)'); ax[1].set_xlabel('Tiempo (s)')
    ax[1].grid(alpha=0.3)
    fig.tight_layout(); fig.savefig(archivo, dpi=150); plt.close(fig)


def main():
    archivo, a0h, a90h, a0c, a90c = sys.argv[1], *map(float, sys.argv[2:6])
    d = np.genfromtxt(archivo, delimiter=',', names=True)
    t = d['t_ms'] / 1000.0
    qh = calibrar(d['adc_hombro'], a0h, a90h)
    qc = calibrar(d['adc_codo'], a0c, a90c)
    for nombre, ref, med in (('hombro', d['q2_ref'], qh), ('codo', d['q3_ref'], qc)):
        _, rmse, emax = errores(ref, med)
        print(f'{nombre}: RMSE = {rmse:.2f} grados, error maximo = {emax:.2f} grados')
        graficar(t, ref, med, f'{nombre.capitalize()}', archivo.replace('.csv', f'_{nombre}.png'))


if __name__ == '__main__':
    main()
