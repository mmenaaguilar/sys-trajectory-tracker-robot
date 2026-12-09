import numpy as np, itertools, time, json
from lib import *
import sg90, modify, kin
P = modify.build()
SV = sg90.servo_body(cable=False)
def m34(T): return np.asarray(T)[:3].tolist()
def place(q):
    F = kin.frames(q)
    o = {k: P[k].transform(m34(F[k])) for k in ['Base', 'BaseSpin', 'BaseArm', 'MidArm', 'GripperArm']}
    for s in ['S1', 'S2', 'S3']: o[s] = SV.transform(m34(F[s]))
    return o
# non-adjacent pairs that could touch
PAIRS = [('MidArm', 'Base'), ('MidArm', 'BaseSpin'), ('MidArm', 'S1'),
         ('GripperArm', 'Base'), ('GripperArm', 'BaseSpin'), ('GripperArm', 'S1'), ('GripperArm', 'BaseArm'), ('GripperArm', 'S2'),
         ('BaseArm', 'Base'), ('S2', 'Base'), ('S2', 'BaseSpin'), ('S3', 'Base'), ('S3', 'BaseSpin'), ('S3', 'S1'), ('S3', 'BaseArm')]
def bb_overlap(a, b):
    A = a.bounding_box(); B = b.bounding_box()
    return all(A[i] < B[i + 3] and B[i] < A[i + 3] for i in range(3))
rng = list(range(-90, 91, 15))
res = {}
t = time.time()
for q1, q2, q3 in itertools.product(rng, rng, rng):
    o = place([0, q1, q2, q3])
    hits = []
    for a, b in PAIRS:
        if bb_overlap(o[a], o[b]) and (o[a] ^ o[b]).volume() > 0.5: hits.append(a + '/' + b)
    zmin = min(o[k].bounding_box()[2] for k in ['BaseArm', 'MidArm', 'GripperArm', 'S2', 'S3'])
    if zmin < 0: hits.append('mesa(z=%.0f)' % zmin)
    res[(q1, q2, q3)] = hits
print('time', time.time() - t)
bad = {k: v for k, v in res.items() if v}
print('combos', len(res), 'con choque', len(bad))
from collections import Counter
print(Counter(h for v in bad.values() for h in v).most_common())
json.dump({str(k): v for k, v in res.items()}, open('coll.json', 'w'))
