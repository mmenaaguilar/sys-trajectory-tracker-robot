"""Masa, centro de masa e inercia de cada eslabon movil a partir de las mallas del CAD.

Las mallas de mallas/ estan en metros y en el marco de la base con q = 0 (postura de calibracion).
PLA macizo de 1,24 g/cm3 (cota superior); cada SG90 es un solido de 9 g con su geometria real.
El resultado se expresa en el marco D-H de cada eslabon, con la inercia respecto al centro de masa.
"""
import os
import numpy as np
import trimesh
import dinamica_4gdl as D

RHO_PLA = 1240.0     # kg/m3
M_SERVO = 0.009      # kg
CARPETA = os.path.join(os.path.dirname(__file__), 'mallas')
ESLABONES = {1: ['BaseSpin', 'servo_hombro'], 2: ['BaseArm', 'servo_codo'],
             3: ['MidArm', 'servo_muneca'], 4: ['GripperArm']}


def propiedades(nombres):
    partes = []
    for n in nombres:
        m = trimesh.load(os.path.join(CARPETA, n + '.ply'), process=False)
        masa = M_SERVO if n.startswith('servo') else m.volume * RHO_PLA
        partes.append((masa, m.center_mass, m.moment_inertia / m.volume * masa))
    mt = sum(p[0] for p in partes)
    c = sum(p[0] * p[1] for p in partes) / mt
    I = sum(Ii + mi * (np.dot(ci - c, ci - c) * np.eye(3) - np.outer(ci - c, ci - c)) for mi, ci, Ii in partes)
    return mt, c, I


if __name__ == '__main__':
    T = D.marcos(np.zeros(4))
    for i, nombres in ESLABONES.items():
        m, c, I = propiedades(nombres)
        R, o = T[i][:3, :3], T[i][:3, 3]
        print(f'Eslabon {i}: masa = {m:.5f} kg')
        print('  centro de masa (m) =', np.round(R.T @ (c - o), 5))
        print('  inercia (kg m2) =\n', np.array2string(R.T @ I @ R, precision=3))
