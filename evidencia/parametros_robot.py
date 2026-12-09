"""Parametros del manipulador de 4 GDL (base, hombro, codo, muneca) con servos SG90.

Unidades SI. Convencion de Denavit-Hartenberg estandar:
    A_i = Rz(theta_i) * Tz(d_i) * Tx(a_i) * Rx(alpha_i),   theta_i = q_i + offset_i
q = 0 en todas las articulaciones corresponde a la postura de calibracion:
brazo recto y vertical, mirando al frente (+X). Angulo nominal del servo = 90 grados + q_i.
"""
import numpy as np

# --- cinematica (m, rad) ---------------------------------------------------
H0 = 0.04995    # altura del eje del hombro sobre la mesa
A0 = 0.00557    # adelanto del eje del hombro respecto al eje de la base
DLAT = -0.0034  # desplazamiento lateral del plano del brazo
L1 = 0.0552     # hombro -> codo
L2 = 0.0502     # codo -> muneca
L3 = 0.0891     # muneca -> punta (TCP)

#        a      alpha        d      offset
DH = [(A0, -np.pi / 2, H0, 0.0),
      (L1, 0.0, DLAT, -np.pi / 2),
      (L2, 0.0, 0.0, 0.0),
      (L3, 0.0, 0.0, 0.0)]

NOMBRES = ['base', 'hombro', 'codo', 'muneca']

# --- limites -----------------------------------------------------------------
Q_MIN = np.radians([-80, -80, -80, -80])   # servo de 10 a 170 grados
Q_MAX = np.radians([80, 80, 80, 80])
QD_MAX = np.radians(500.0)        # SG90: 0,12 s/60 grados a 4,8 V
TAU_BLOQUEO = 1.8 * 9.81 / 100    # 1,8 kg*cm -> 0,1766 N*m

# --- propiedades de masa (propiedades_masa_cad.py) ------------------------------
# PLA macizo 1,24 g/cm3 (cota superior) + SG90 de 9 g modelado como solido.
# Centro de masa e inercia expresados en el marco D-H de cada eslabon;
# la inercia es respecto al centro de masa.
MASA = np.array([0.02481, 0.01877, 0.01817, 0.01318])
COM = np.array([[-0.00512, 0.00474, 0.00281],
                [-0.01327, 0.0, 0.00680],
                [-0.01205, 0.0, 0.00672],
                [-0.05204, -0.00003, 0.00412]])
INERCIA = np.array([
    [[4.766e-06, 4.661e-08, 9.999e-09], [4.661e-08, 7.329e-06, 3.240e-07], [9.999e-09, 3.240e-07, 4.496e-06]],
    [[3.111e-06, 0.0, 7.385e-07], [0.0, 8.616e-06, 0.0], [7.385e-07, 0.0, 6.158e-06]],
    [[2.590e-06, 0.0, 4.015e-07], [0.0, 7.163e-06, 0.0], [4.015e-07, 0.0, 5.203e-06]],
    [[1.998e-06, 3.376e-09, 1.052e-06], [3.376e-09, 7.806e-06, 0.0], [1.052e-06, 0.0, 6.362e-06]]])

G_VEC = np.array([0.0, 0.0, -9.81])
