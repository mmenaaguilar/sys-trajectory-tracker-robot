"""Seguimiento de trayectorias cartesianas: misma logica que kin.h (ikCentrado / ikSeguir).

El brazo tiene 4 GDL y la tarea fija solo la posicion (x, y, z) de la punta; el grado de libertad
sobrante es la inclinacion phi de la punta. Para reposicionar se usa la solucion mas centrada
(mas lejos de los limites); para trazar, la mas centrada entre las que no mueven ningun servo
mas de 8 grados por paso de 2 mm.
"""
import numpy as np
import parametros_robot as P
from seguridad import segura

A0, H0, L1, L2, L3, DL = (v * 1000 for v in (P.A0, P.H0, P.L1, P.L2, P.L3, P.DLAT))   # mm


def fk(qd):
    a = np.radians(np.cumsum(qd[1:]))
    r = A0 + L1 * np.sin(a[0]) + L2 * np.sin(a[1]) + L3 * np.sin(a[2])
    z = H0 + L1 * np.cos(a[0]) + L2 * np.cos(a[1]) + L3 * np.cos(a[2])
    c, s = np.cos(np.radians(qd[0])), np.sin(np.radians(qd[0]))
    return np.array([r * c - DL * s, r * s + DL * c, z])


def todas(p, phi):
    x, y, z = p
    rho2 = x * x + y * y
    if rho2 <= DL * DL:
        return []
    rabs = np.sqrt(rho2 - DL * DL)
    sols = []
    for r, ph in ((rabs, phi), (-rabs, -phi)):
        q0 = (np.degrees(np.arctan2(y, x) - np.arctan2(DL, r)) + 180) % 360 - 180
        phr = np.radians(ph)
        u, v = r - A0 - L3 * np.sin(phr), z - H0 - L3 * np.cos(phr)
        c2 = (u * u + v * v - L1 * L1 - L2 * L2) / (2 * L1 * L2)
        if abs(c2) > 1:
            continue
        beta = np.arctan2(u, v)
        for sg in (1, -1):
            a2 = sg * np.arccos(c2)
            a1 = beta - np.arctan2(L2 * np.sin(a2), L1 + L2 * np.cos(a2))
            t = np.array([q0, np.degrees(a1), np.degrees(a2), 0.0])
            t[3] = ph - t[1] - t[2]
            if segura(np.radians(t)):
                sols.append(t)
    return sols


def costo(t):
    return np.max(np.abs(t[1:]))


def ik_centrado(p):
    mejor, phi_m = None, None
    for phi in range(-180, 181, 3):
        for t in todas(p, phi):
            if mejor is None or costo(t) < costo(mejor):
                mejor, phi_m = t, phi
    return mejor, phi_m


def ik_seguir(p, q_prev, phi_prev, paso_max=8.0):
    mejor, phi_m = None, None
    for k in range(-5, 6):
        phi = phi_prev + 3 * k
        for t in todas(p, phi):
            if np.max(np.abs(t - q_prev)) < paso_max and (mejor is None or costo(t) < costo(mejor)):
                mejor, phi_m = t, phi
    if mejor is not None:
        return mejor, phi_m
    for phi in range(-180, 181, 3):
        for t in todas(p, phi):
            if mejor is None or np.max(np.abs(t - q_prev)) < np.max(np.abs(mejor - q_prev)):
                mejor, phi_m = t, phi
    return mejor, phi_m


def trazar(puntos, paso=2.0):
    """Reposiciona en el primer punto y traza rectas entre puntos sucesivos (como 'ir' + 'linea')."""
    q, phi = ik_centrado(puntos[0])
    Q, X = [q], [fk(q)]
    for a, b in zip(puntos[:-1], puntos[1:]):
        n = max(1, int(np.ceil(np.linalg.norm(b - a) / paso)))
        for k in range(1, n + 1):
            q, phi = ik_seguir(a + (b - a) * k / n, q, phi)
            Q.append(q); X.append(fk(q))
    return np.array(Q), np.array(X)
