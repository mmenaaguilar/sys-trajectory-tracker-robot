"""Regla de seguridad del sketch (kin.h::seguro): limites de +-80 grados, todo el brazo a 12 mm
o mas sobre la mesa y, a menos de 45 mm del eje de la base, a 50 mm o mas de altura."""
import numpy as np
import parametros_robot as P

ZMIN, RBASE, ZBASE = 0.012, 0.045, 0.050


def segura(q):
    q = np.asarray(q)
    if np.any(q < P.Q_MIN - 1e-6) or np.any(q > P.Q_MAX + 1e-6):
        return False
    a = np.cumsum(q[1:])
    x, z = P.A0, P.H0
    for Li, ai in zip((P.L1, P.L2, P.L3), a):
        for f in (0.5, 1.0):
            xx, zz = x + f * Li * np.sin(ai), z + f * Li * np.cos(ai)
            if zz < ZMIN or (abs(xx) < RBASE and zz < ZBASE):
                return False
        x, z = x + Li * np.sin(ai), z + Li * np.cos(ai)
    return True
