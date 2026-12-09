# literal float32 transliteration of firmware/calibracion/BrazoSG90/kin.h
import numpy as np, kin as model, json
f = np.float32
A0, H0, L1, L2, L3, DLAT = f(5.57), f(49.95), f(55.2), f(50.2), f(89.1), f(-3.4)
QMIN, QMAX, ZMIN, RBASE, ZBASE = f(-90), f(90), f(12), f(45), f(50)
D2R, R2D = f(0.017453292519943), f(57.29577951308232)
sin, cos, atan2, sqrt, acos = (lambda a: f(np.sin(f(a)))), (lambda a: f(np.cos(f(a)))), (lambda a, b: f(np.arctan2(f(a), f(b)))), (lambda a: f(np.sqrt(f(a)))), (lambda a: f(np.arccos(f(a))))
def fk(q):
    q = [f(v) for v in q]
    a1, a12, a123 = q[1]*D2R, (q[1]+q[2])*D2R, (q[1]+q[2]+q[3])*D2R
    r = A0 + L1*sin(a1) + L2*sin(a12) + L3*sin(a123); z = H0 + L1*cos(a1) + L2*cos(a12) + L3*cos(a123)
    c, s = cos(q[0]*D2R), sin(q[0]*D2R)
    return np.array([r*c - DLAT*s, r*s + DLAT*c, z])
def seguro(q):
    q = [f(v) for v in q]
    for v in q:
        if v < QMIN - f(.01) or v > QMAX + f(.01): return False
    a = [q[1]*D2R, (q[1]+q[2])*D2R, (q[1]+q[2]+q[3])*D2R]; L = [L1, L2, L3]; x, z = A0, H0
    for k in range(3):
        for fr in (1, 2):
            xx = x + f(.5)*fr*L[k]*sin(a[k]); zz = z + f(.5)*fr*L[k]*cos(a[k])
            if zz < ZMIN: return False
            if abs(xx) < RBASE and zz < ZBASE: return False
        x += L[k]*sin(a[k]); z += L[k]*cos(a[k])
    return True
def norm180(a):
    while a > 180: a -= f(360)
    while a < -180: a += f(360)
    return f(a)
def ik(x, y, z, phi):
    x, y, z, phi = f(x), f(y), f(z), f(phi)
    rho2 = x*x + y*y
    if rho2 <= DLAT*DLAT: return None
    rabs = sqrt(rho2 - DLAT*DLAT)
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
            if seguro(t): return t
    return None
def rplane(q):
    a = np.radians(np.cumsum(q[1:])); return A0 + L1*np.sin(a[0]) + L2*np.sin(a[1]) + L3*np.sin(a[2])
if __name__ == '__main__':
    rng = np.random.default_rng(1)
    # 1) fk of header == full 3D model
    e = max(np.abs(fk(q) - model.tip(list(q))).max() for q in rng.uniform(-90, 90, (2000, 4)))
    print('FK header vs modelo 3D: error max %.4f mm' % e)
    # 2) ik round-trip on reachable safe poses
    n = ok = 0; emax = 0
    for q in rng.uniform(-90, 90, (5000, 4)):
        if not seguro(q): continue
        p = fk(q); phi = (q[1] + q[2] + q[3]) * (1 if rplane(q) >= 0 else -1); n += 1
        s = ik(*p, phi)
        if s is not None:
            ok += 1; emax = max(emax, np.abs(fk(s) - p).max())
    print('IK: %d posturas seguras, resueltas %d, error max FK(IK) %.4f mm' % (n, ok, emax))
    # 3) seguro() vs collision grid
    res = json.load(open('coll.json')); fa = 0
    for k, v in res.items():
        q = [0] + json.loads(k.replace('(', '[').replace(')', ']'))
        if v and seguro(q): fa += 1
    print('seguro() acepta posturas que chocan:', fa)
