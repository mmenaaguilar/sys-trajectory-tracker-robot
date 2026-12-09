# simulates BrazoSG90.ino commands irA / lineaA / demo with the kin.h logic (float32 mirror)
import numpy as np
from kin_mirror import fk, seguro
from ik3 import ik_centrado, ik_seguir, phi_de, jump, todas, costo
def camino(qa, qb, n=20):
    return all(seguro([float(a) + (float(b) - float(a)) * k / n for a, b in zip(qa, qb)]) for k in range(n + 1))
def ik_centrado_phi(p):
    best = None; bc = 1e9; bphi = None
    for k in range(-60, 61):
        for t in todas(p, 3 * k):
            c = costo(t)
            if c < bc: bc, best, bphi = c, t, 3 * k
    return best, bphi
class Brazo:
    def __init__(s): s.q = [0., 0, 0, 0]; s.phi = 0.; s.maxj = 0; s.inseguro = 0
    def mover(s, t):
        if not camino(s.q, t, 40): s.inseguro += 1
        s.q = [float(v) for v in t]
    def irA(s, p):
        t, ph = ik_centrado_phi(p)
        if t is None: return 'fuera'
        if not camino(s.q, t):
            h = [0, 0, 0, 0]
            if not (camino(s.q, h) and camino(h, t)): return 'sin camino'
            s.mover(h)
        s.mover(t); s.phi = ph; return 'ok'
    def lineaA(s, p):
        p0 = fk(s.q); d = np.asarray(p, float) - p0; n = max(1, int(np.ceil(np.linalg.norm(d) / 2)))
        for k in range(1, n + 1):
            t, ph = ik_seguir(p0 + d * k / n, s.q, s.phi)
            if t is None or (jump(t, s.q) >= 8 and not camino(s.q, t)): return f'detenido paso {k}'
            s.maxj = max(s.maxj, jump(t, s.q)); s.mover(t); s.phi = ph
        return 'ok'
b = Brazo(); cx, cy, cz, R = 110, 0, 130, 40
r = [b.irA((cx + R, cy, cz))]
for i in range(1, 121):
    a = np.radians(3 * i); r.append(b.lineaA((cx + R * np.cos(a), cy + R * np.sin(a), cz)))
print('demo:', set(r), 'salto max %.1f' % b.maxj, 'movimientos inseguros', b.inseguro, 'punta final', fk(b.q).round(1))
# random ir sequences
rng = np.random.default_rng(7); b = Brazo(); res = {}
for _ in range(80):
    qq = rng.uniform(-85, 85, 4)
    if not seguro(qq): continue
    o = b.irA(fk(qq)); res[o] = res.get(o, 0) + 1
print('ir aleatorios:', res, 'movimientos inseguros', b.inseguro)
# random lines after ir
b = Brazo(); res = {}
for _ in range(40):
    qa, qb = rng.uniform(-80, 80, 4), rng.uniform(-80, 80, 4)
    if not (seguro(qa) and seguro(qb)): continue
    b.irA(fk(qa)); o = b.lineaA(fk(qb)); o = 'ok' if o == 'ok' else 'detenido'; res[o] = res.get(o, 0) + 1
print('lineas aleatorias:', res, 'movimientos inseguros', b.inseguro)
