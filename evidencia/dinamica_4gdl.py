"""Modelo dinamico M(q) q'' + C(q,q') q' + G(q) = tau del manipulador de 4 GDL."""
import numpy as np
import parametros_robot as P


def _A(a, alpha, d, theta):
    ca, sa, ct, st = np.cos(alpha), np.sin(alpha), np.cos(theta), np.sin(theta)
    return np.array([[ct, -st * ca, st * sa, a * ct],
                     [st, ct * ca, -ct * sa, a * st],
                     [0.0, sa, ca, d],
                     [0.0, 0.0, 0.0, 1.0]])


def marcos(q):
    """T_0^i para i = 0..4 (lista de matrices 4x4)."""
    T = [np.eye(4)]
    for (a, al, d, off), qi in zip(P.DH, q):
        T.append(T[-1] @ _A(a, al, d, qi + off))
    return T


def tcp(q):
    return marcos(q)[-1][:3, 3]


def _jacobianos(q, carga=0.0):
    """Jacobianos lineal y angular del centro de masa de cada eslabon (y de la carga en el TCP)."""
    T = marcos(q)
    z = [Ti[:3, 2] for Ti in T[:4]]
    o = [Ti[:3, 3] for Ti in T[:4]]
    cuerpos = []
    for i in range(4):
        R, p = T[i + 1][:3, :3], T[i + 1][:3, 3]
        pc = p + R @ P.COM[i]
        Jv = np.zeros((3, 4)); Jw = np.zeros((3, 4))
        for j in range(i + 1):
            Jv[:, j] = np.cross(z[j], pc - o[j]); Jw[:, j] = z[j]
        cuerpos.append((P.MASA[i], R @ P.INERCIA[i] @ R.T, Jv, Jw))
    if carga > 0:
        pt = T[4][:3, 3]
        Jv = np.zeros((3, 4))
        for j in range(4):
            Jv[:, j] = np.cross(z[j], pt - o[j])
        cuerpos.append((carga, np.zeros((3, 3)), Jv, np.zeros((3, 4))))
    return cuerpos


def M(q, carga=0.0):
    Mq = np.zeros((4, 4))
    for m, I, Jv, Jw in _jacobianos(q, carga):
        Mq += m * Jv.T @ Jv + Jw.T @ I @ Jw
    return Mq


def G(q, carga=0.0):
    return -sum(Jv.T @ (m * P.G_VEC) for m, I, Jv, Jw in _jacobianos(q, carga))


def C(q, qd, carga=0.0, h=1e-5):
    """Matriz de Coriolis con simbolos de Christoffel; dM/dq por diferencias centrales."""
    dM = []
    for k in range(4):
        e = np.zeros(4); e[k] = h
        dM.append((M(q + e, carga) - M(q - e, carga)) / (2 * h))
    Cq = np.zeros((4, 4))
    for i in range(4):
        for j in range(4):
            Cq[i, j] = sum(0.5 * (dM[k][i, j] + dM[j][i, k] - dM[i][j, k]) * qd[k] for k in range(4))
    return Cq


def tau(q, qd, qdd, carga=0.0):
    return M(q, carga) @ qdd + C(q, qd, carga) @ qd + G(q, carga)
