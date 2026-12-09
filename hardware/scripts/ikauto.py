import numpy as np
from kin_mirror import ik, fk
def ik_auto(p, phi_pref, qprev, maxjump=25.0):
    first = None
    for k in range(0, 61):  # 0, +3, -3, +6, -6 ... +-180? step 3 => up to +-90 explored
        for sgn in ((1,) if k == 0 else (1, -1)):
            phi = phi_pref + sgn * 3 * k
            q = ik(*p, phi)
            if q is None: continue
            if first is None: first = (q, phi)
            if qprev is None or max(abs(float(a) - float(b)) for a, b in zip(q, qprev)) < maxjump:
                return q, phi
    return first if first else (None, None)
def run(name, pts, phi0=90):
    q = None; phi = phi0; fails = 0; jumps = []
    for p in pts:
        qn, ph = ik_auto(p, phi, q)
        if qn is None: fails += 1; continue
        if q is not None: jumps.append(max(abs(float(a) - float(b)) for a, b in zip(qn, q)))
        q, phi = qn, ph
    print(f'{name}: fallan {fails}/{len(pts)}, salto max entre pasos {max(jumps):.1f} grados')
if __name__ == '__main__':
    t = np.linspace(0, 2*np.pi, 91)
    for cx, cz, R in [(120, 100, 30), (120, 120, 30), (110, 130, 40), (130, 90, 30), (100, 60, 25)]:
        run(f'circulo horizontal centro ({cx},0,{cz}) R{R}', [(cx + R*np.cos(a), R*np.sin(a), cz) for a in t])
    run('helice', [(115 + 30*np.cos(a), 30*np.sin(a), 70 + a/(4*np.pi)*90) for a in np.linspace(0, 4*np.pi, 181)])
    sq = []
    for (a, b), (c, d) in zip([(-40, 80), (40, 80), (40, 160), (-40, 160)], [(40, 80), (40, 160), (-40, 160), (-40, 80)]):
        for s in np.linspace(0, 1, 21): sq.append((130, a + (c - a)*s, b + (d - b)*s))
    run('cuadrado vertical x=130, 80x80', sq)
