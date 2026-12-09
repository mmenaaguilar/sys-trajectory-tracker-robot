"""Trayectoria quintica sincronizada en espacio articular y su dinamica inversa."""
import numpy as np
import dinamica_4gdl as D


def quintica(q0, qf, T, n=201):
    t = np.linspace(0.0, T, n)
    s = t / T
    dq = np.asarray(qf) - np.asarray(q0)
    q = q0 + np.outer(10 * s**3 - 15 * s**4 + 6 * s**5, dq)
    qd = np.outer((30 * s**2 - 60 * s**3 + 30 * s**4) / T, dq)
    qdd = np.outer((60 * s - 180 * s**2 + 120 * s**3) / T**2, dq)
    return t, q, qd, qdd


def dinamica_inversa(q, qd, qdd, carga=0.0):
    return np.array([D.tau(a, b, c, carga) for a, b, c in zip(q, qd, qdd)])
