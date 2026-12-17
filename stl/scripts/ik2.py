import numpy as np
from kin_mirror import f, sin, cos, atan2, sqrt, acos, A0, H0, L1, L2, L3, DLAT, D2R, R2D, seguro, norm180, fk
def ik(x, y, z, phi, qprev=None):
    x, y, z, phi = f(x), f(y), f(z), f(phi)
    rho2 = x*x + y*y
    if rho2 <= DLAT*DLAT: return None, 1e9
    rabs = sqrt(rho2 - DLAT*DLAT); best = None; bj = f(1e9)
    for lado in (0, 1):
        r = rabs if lado == 0 else -rabs
        ph = (phi if lado == 0 else -phi)*D2R
        q0 = norm180((atan2(y, x) - atan2(DLAT, r))*R2D)
        u = r - A0 - L3*sin(ph); v = z - H0 - L3*cos(ph)
        c2 = (u*u + v*v - L1*L1 - L2*L2)/(f(2)*L1*L2)
        if c2 > 1 or c2 < -1: continue
        beta = atan2(u, v)
        for sol in (0, 1):
            a2 = acos(c2)*(f(1) if sol == 0 else f(-1)); a1 = beta - atan2(L2*sin(a2), L1 + L2*cos(a2))
            t = [q0, a1*R2D, a2*R2D, f(0)]; t[3] = ph*R2D - t[1] - t[2]
            if not seguro(t): continue
            if qprev is None: return t, f(0)
            j = max(abs(t[i] - f(qprev[i])) for i in range(4))
            if j < bj: bj, best = j, t
    return best, bj
def ik_auto(p, phi_pref, qprev, buena=8.0):
    best = None; bj = 1e9; bphi = None
    for k in range(0, 61):
        for sgn in ((1,) if k == 0 else (1, -1)):
            phi = phi_pref + sgn*3*k
            t, j = ik(*p, phi, qprev)
            if t is None: continue
            if j < buena: return t, phi
            if j < bj: best, bj, bphi = t, j, phi
    return best, bphi
def run(name, pts, q0=(0, 0, 0, 0), phi0=0.0):
    q = list(q0); phi = phi0; worst = 0; fails = 0; n = 0
    for p in pts:
        p = np.asarray(p, float)
        qn, ph = ik_auto(p, phi, q)
        if qn is None: fails += 1; continue
        worst = max(worst, max(abs(float(a) - float(b)) for a, b in zip(qn, q))); q = [float(v) for v in qn]; phi = float(ph); n += 1
    print(f'{name}: fallan {fails}/{len(pts)}  salto max {worst:.1f} grados  (phi final {phi:.0f})')
    return q, phi
def linea(a, b):
    a, b = np.asarray(a, float), np.asarray(b, float); n = max(1, int(np.ceil(np.linalg.norm(b - a)/2)))
    return [a + (b - a)*k/n for k in range(1, n + 1)]
if __name__ == '__main__':
    home = fk([0, 0, 0, 0])
    cx, cy, cz, R = 110, 0, 130, 40
    circ = []
    prev = np.array((cx + R, cy, cz))
    for i in range(1, 121):
        a = np.radians(3*i); nxt = np.array((cx + R*np.cos(a), cy + R*np.sin(a), cz)); circ += linea(prev, nxt); prev = nxt
    q, phi = run('demo: home -> inicio del circulo', linea(home, (cx + R, cy, cz)))
    run('demo: circulo R40', circ, q, phi)
    t = np.linspace(0, 2*np.pi, 181)
    for c in [(120, 0, 100, 30), (130, 0, 90, 30), (100, 0, 60, 25)]:
        pts = [(c[0] + c[3]*np.cos(a), c[3]*np.sin(a), c[2]) for a in t]
        q, phi = run(f'home -> circulo {c}', linea(home, pts[0])); run(f'   circulo {c}', pts, q, phi)
    hel = [(115 + 30*np.cos(a), 30*np.sin(a), 70 + a/(4*np.pi)*90) for a in np.linspace(0, 4*np.pi, 361)]
    q, phi = run('home -> helice', linea(home, hel[0])); run('   helice', hel, q, phi)
    sq = []
    for a, b in zip([(130, -40, 80), (130, 40, 80), (130, 40, 160), (130, -40, 160)], [(130, 40, 80), (130, 40, 160), (130, -40, 160), (130, -40, 80)]): sq += linea(a, b)
    q, phi = run('home -> cuadrado', linea(home, sq[0])); run('   cuadrado vertical', sq, q, phi)
    # random targets from home (point-to-point lines), worst jump
    rng = np.random.default_rng(3); worst = 0; fails = 0
    for _ in range(40):
        qq = rng.uniform(-80, 80, 4)
        if not seguro(qq): continue
        tgt = fk(qq)
        qend, _ = ik_auto(tgt, 0, [0, 0, 0, 0])
        if qend is None: fails += 1
    print('objetivos aleatorios alcanzables desde home, fallan', fails)
