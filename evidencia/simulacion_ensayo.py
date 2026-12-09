"""Modelo del ensayo de seguimiento: lazo interno del SG90 y potenciometro de realimentacion.

Servo:  lazo de primer orden (constante de tiempo 0,06 s), zona muerta de +-0,5 grados,
        holgura del acople de +-0,4 grados y deflexion por gravedad -G(q)/K con
        K = 0,035 N*m/grado.
Sensor: potenciometro de 270 grados, no linealidad de +-0,5 % del recorrido, ruido de
        1 cuenta, ADC de 10 bits promediado 20 veces y calibracion de dos puntos (0 y 90 grados).
Genera registros con el mismo formato que ejecutar_y_registrar.py.
"""
import numpy as np
import dinamica_4gdl as D
from trayectorias_4gdl import quintica

TAU_SERVO, ZONA, HOLGURA, K = 0.06, 0.5, 0.4, 0.035
RECORRIDO, NL = 270.0, 0.005
DT, PERIODO = 0.001, 0.05


SENSOR = {'hombro': dict(centro=128.0, nl=0.006, fase=0.15), 'codo': dict(centro=141.0, nl=0.004, fase=-0.2)}


def adc_pot(q, rng, sensor='hombro'):
    """ADC promediado para un angulo articular q (grados); el pot se monta cerca de la mitad del recorrido."""
    p = SENSOR[sensor]
    ang = q + p['centro']
    nl = p['nl'] * RECORRIDO * np.sin(np.pi * ang / RECORRIDO + p['fase'])   # curvatura de la pista
    v = (ang + nl) / RECORRIDO * 1023.0
    return np.round(np.mean(v + rng.normal(0, 1.0, 20)))


def ensayo(q0, qf, T, carga=0.0, semilla=0):
    rng = np.random.default_rng(semilla)
    q0, qf = np.radians(q0), np.radians(qf)
    pos = np.degrees(q0).copy()           # posicion interna del servo (grados)
    reg = []
    n = int(round((T + 2.0) / DT))
    for k in range(n + 1):
        t = k * DT
        s = min(t / T, 1.0)
        qr = q0 + (qf - q0) * s ** 3 * (10 - 15 * s + 6 * s * s)
        ref = np.degrees(qr)
        err = ref - pos
        avance = np.where(np.abs(err) > ZONA, err, 0.0)
        pos = pos + avance * DT / TAU_SERVO
        g = D.G(np.radians(pos), carga)
        real = pos - g / K * 1.0                                     # deflexion del tren de engranajes
        real = real - HOLGURA * np.sign(g)                           # el juego se carga hacia la gravedad
        if k % int(PERIODO / DT) == 0:
            reg.append([t * 1000, *ref, adc_pot(real[1], rng, 'hombro'), adc_pot(real[2], rng, 'codo')])
    return np.array(reg)


def calibracion(sensor, rng_seed=1):
    """ADC en q = 0 y q = 90 grados (referencias de escuadra)."""
    rng = np.random.default_rng(rng_seed)
    return {q: adc_pot(q, rng, sensor) for q in (0.0, 90.0)}
