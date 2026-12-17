import numpy as np
from kin_mirror import f, seguro, fk
from ik2 import ik, linea
def costo(t): return max(abs(float(v)) for v in t[1:])   # stay away from +-90 limits (base excluded)
def ik_centrado(p):
    best = None; bc = 1e9
    for k in range(-60, 61):
        phi = 3*k
        for qp in (None,):
            pass
        # evaluate all 4 branches: use qprev=None trick -> need all; call with a dummy far qprev per branch
        for t in todas(p, phi):
            c = costo(t)
            if c < bc: bc, best = c, t
    return best
def todas(p, phi):
    from kin_mirror import sin, cos, atan2, sqrt, acos, A0, H0, L1, L2, L3, DLAT, D2R, R2D, norm180
    x, y, z = (f(v) for v in p); phi = f(phi); out = []
    rho2 = x*x + y*y
    if rho2 <= DLAT*DLAT: return out
    rabs = sqrt(rho2 - DLAT*DLAT)
    for lado in (0, 1):
        r = rabs if lado == 0 else -rabs; ph = (phi if lado == 0 else -phi)*D2R
        q0 = norm180((atan2(y, x) - atan2(DLAT, r))*R2D)
        u = r - A0 - L3*sin(ph); v = z - H0 - L3*cos(ph)
        c2 = (u*u + v*v - L1*L1 - L2*L2)/(f(2)*L1*L2)
        if c2 > 1 or c2 < -1: continue
        beta = atan2(u, v)
        for sol in (0, 1):
            a2 = acos(c2)*(f(1) if sol == 0 else f(-1)); a1 = beta - atan2(L2*sin(a2), L1 + L2*cos(a2))
            t = [q0, a1*R2D, a2*R2D, f(0)]; t[3] = ph*R2D - t[1] - t[2]
            if seguro(t): out.append(t)
    return out
def jump(a, b): return max(abs(float(x) - float(y)) for x, y in zip(a, b))
def ik_seguir(p, qprev, phiprev, paso_max=8.0):
    best = None; bc = 1e9; bphi = None
    for k in range(-5, 6):
        phi = phiprev + 3*k
        for t in todas(p, phi):
            if jump(t, qprev) < paso_max:
                c = costo(t)
                if c < bc: bc, best, bphi = c, t, phi
    if best is not None: return best, bphi
    # fallback: smallest jump over full range
    bj = 1e9
    for k in range(-60, 61):
        phi = 3*k
        for t in todas(p, phi):
            j = jump(t, qprev)
            if j < bj: bj, best, bphi = j, t, phi
    return best, bphi
def phi_de(t):
    from kin_mirror import A0, L1, L2, L3
    a = np.radians(np.cumsum([float(v) for v in t[1:]])); r = A0 + L1*np.sin(a[0]) + L2*np.sin(a[1]) + L3*np.sin(a[2])
    s = float(t[1] + t[2] + t[3]); return s if r >= 0 else -s
def camino_juntas_seguro(qa, qb, n=40):
    return all(seguro([float(a) + (float(b) - float(a))*k/n for a, b in zip(qa, qb)]) for k in range(n + 1))
def seguir(name, pts):
    q = ik_centrado(pts[0]); phi = phi_de(q); worst = 0; fails = 0
    ok_path = camino_juntas_seguro([0, 0, 0, 0], q)
    for p in pts[1:]:
        t, ph = ik_seguir(p, q, phi)
        if t is None: fails += 1; continue
        worst = max(worst, jump(t, q)); q, phi = t, ph
    print(f'{name}: ir(home->inicio) seguro={ok_path}  fallan {fails}  salto max {worst:.1f}  max|q| final {costo(q):.0f}')
if __name__ == '__main__':
    t = np.linspace(0, 2*np.pi, 121)
    def circ(cx, cz, R, n=121):
        pts = []; prev = None
        for a in np.linspace(0, 2*np.pi, n):
            nxt = np.array((cx + R*np.cos(a), R*np.sin(a), cz))
            pts += [nxt] if prev is None else linea(prev, nxt); prev = nxt
        return pts
    seguir('demo circulo R40 (110,0,130)', circ(110, 130, 40))
    for c in [(120, 100, 30), (130, 90, 30), (100, 60, 25), (150, 50, 30), (80, 180, 30)]:
        seguir(f'circulo {c}', circ(*c))
    hel = []; prev = None
    for a in np.linspace(0, 4*np.pi, 241):
        nxt = np.array((115 + 30*np.cos(a), 30*np.sin(a), 70 + a/(4*np.pi)*90)); hel += [nxt] if prev is None else linea(prev, nxt); prev = nxt
    seguir('helice', hel)
    sq = []
    for a, b in zip([(130, -40, 80), (130, 40, 80), (130, 40, 160), (130, -40, 160)], [(130, 40, 80), (130, 40, 160), (130, -40, 160), (130, -40, 80)]): sq += linea(a, b)
    seguir('cuadrado vertical', [np.array((130, -40, 80))] + sq)
    # joint-space reposition safety between random reachable points
    rng = np.random.default_rng(5); bad = 0; n = 0
    for _ in range(300):
        qa, qb = rng.uniform(-85, 85, 4), rng.uniform(-85, 85, 4)
        if not (seguro(qa) and seguro(qb)): continue
        A = ik_centrado(fk(qa)); B = ik_centrado(fk(qb)); n += 1
        if not camino_juntas_seguro(A, B): bad += 1
    print(f'reposicion por juntas entre {n} pares aleatorios: caminos con choque {bad}')
