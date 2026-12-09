"""Revisa la salida de la simulacion: seguridad de cada postura, velocidad de los servos y
error de la punta respecto a un circulo (si se pide)."""
import sys, math, csv
A0, H0, L1, L2, L3, DLAT = 5.57, 49.95, 55.2, 50.2, 89.1, -3.4
D = math.radians

def fk(q):
    a1, a12, a123 = D(q[1]), D(q[1] + q[2]), D(q[1] + q[2] + q[3])
    r = A0 + L1 * math.sin(a1) + L2 * math.sin(a12) + L3 * math.sin(a123)
    z = H0 + L1 * math.cos(a1) + L2 * math.cos(a12) + L3 * math.cos(a123)
    c, s = math.cos(D(q[0])), math.sin(D(q[0]))
    return (r * c - DLAT * s, r * s + DLAT * c, z)

def seguro(q):
    if any(v < -80.01 or v > 80.01 for v in q): return False
    a = [D(q[1]), D(q[1] + q[2]), D(q[1] + q[2] + q[3])]
    x, z = A0, H0
    for Lk, ak in zip((L1, L2, L3), a):
        for f in (0.5, 1.0):
            xx, zz = x + f * Lk * math.sin(ak), z + f * Lk * math.cos(ak)
            if zz < 12 or (abs(xx) < 45 and zz < 50): return False
        x, z = x + Lk * math.sin(ak), z + Lk * math.cos(ak)
    return True

filas = list(csv.DictReader(open(sys.argv[1])))
vistos=set(); filas=[f for f in filas if not (f['t'] in vistos or vistos.add(f['t']))]
Q = [[float(f['q%d' % j]) for j in range(4)] for f in filas]
T = [float(f['t']) for f in filas]
inseg = sum(not seguro(q) for q in Q)
wmax, tw = 0, 0
for i in range(1, len(Q)):
    dt = T[i] - T[i - 1]
    w = max(abs(Q[i][j] - Q[i - 1][j]) for j in range(4)) / dt
    if w > wmax: wmax, tw = w, T[i]
print('cuadros: %d  posturas inseguras: %d  vel. max de un servo: %.0f grados/s (t=%.2f)' % (len(Q), inseg, wmax, tw))
# saltos de aceleracion: cambio de velocidad entre cuadros
amax = 0
for i in range(2, len(Q)):
    dt = T[i] - T[i - 1]
    a = max(abs((Q[i][j] - Q[i - 1][j]) - (Q[i - 1][j] - Q[i - 2][j])) for j in range(4)) / dt / dt
    amax = max(amax, a)
print('aceleracion max de un servo: %.0f grados/s^2' % amax)
if len(sys.argv) > 2 and sys.argv[2] == 'circulo':
    led = [int(f['led_punta']) for f in filas]
    errs = []
    for q, l in zip(Q, led):
        if not l: continue
        x, y, z = fk(q)
        errs.append(math.hypot(x - 130, math.hypot(y, z - 130) - 35))
    errs.sort()
    print('con LED encendido: %d cuadros; error de la punta al circulo: medio %.2f mm, p95 %.2f, max %.2f mm'
          % (len(errs), sum(errs) / len(errs), errs[int(.95 * len(errs))], errs[-1]))
    # velocidad de la punta con LED encendido
    vs = []
    for i in range(1, len(Q)):
        if led[i] and led[i - 1]:
            p, r = fk(Q[i]), fk(Q[i - 1])
            vs.append(math.dist(p, r) / (T[i] - T[i - 1]))
    vs.sort()
    print('velocidad de la punta: mediana %.1f mm/s, max %.1f mm/s' % (vs[len(vs) // 2], vs[-1]))
if len(sys.argv) > 2 and sys.argv[2] == 'pos':
    for t in map(float, sys.argv[3:]):
        i = min(range(len(T)), key=lambda k: abs(T[k] - t))
        print('t=%.1f q=%s punta=%s' % (T[i], [round(v, 1) for v in Q[i]], [round(v, 1) for v in fk(Q[i])]))
