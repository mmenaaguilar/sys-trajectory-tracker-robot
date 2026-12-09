"""Ajuste v2 (3 dic 2026) sobre los STL de hardware/stl/ ya corregidos.
- Separación interior entre patas de la horquilla: BaseArm 36.7, MidArm 32.4, GripperArm 32.4 mm
  (se acorta el tramo recto que modify.py había insertado; nada más cambia de forma).
- Ranura del brazo del horn entre las orejitas: 6.4 -> 6.3 mm (0.05 mm por lado).
Coordenadas: las de los STL de hardware/stl (eje de la horquilla a lo largo de X, z = 0 en la cama).
"""
import os, numpy as np, trimesh, manifold3d as mf
from lib import box, tomesh
M = mf.Manifold
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, '..', 'stl')
DST = os.path.join(HERE, '..', 'stl_v2')

GAP_NEW = {'BaseArm': 36.7, 'MidArm': 32.4, 'GripperArm': 32.4}
# zona de sección constante (tramo recto insertado), medida en estos STL
UNIFORM = {'BaseArm': (-7.9, -4.5), 'MidArm': (-9.3, -6.5), 'GripperArm': (-8.9, -6.3)}
SLOT_OLD, SLOT_NEW, SLOT_C = 6.4, 6.3, 8.0


def load(p):
    t = trimesh.load(p)
    m = M(mf.Mesh(vert_properties=np.asarray(t.vertices, np.float32), tri_verts=np.asarray(t.faces, np.uint32)))
    assert m.status() == mf.Error.NoError
    return m


def leg_faces(m, y0):
    t = tomesh(m)
    locs, _, _ = t.ray.intersects_location([[-60, y0 + 3.0, 8.0]], [[1, 0, 0]])
    return np.sort(locs[:, 0])  # [horn ext, horn int, pivot int, pivot ext]


def slot(m, xmin):
    t = tomesh(m)
    ys = np.linspace(t.bounds[0, 1], t.bounds[1, 1], 400)
    for y in ys:
        locs, _, _ = t.ray.intersects_location([[xmin + 1.0, y, -5]], [[0, 0, 1]])
        if len(locs) == 4:
            z = np.sort(locs[:, 2]); return z[2] - z[1]
    return None


def shrink(m, a, b, s):
    c = (a + b) / 2 - s / 2          # quitar [c, c+s], dentro de la zona uniforme
    assert a < c and c + s < b
    left = m.trim_by_plane([-1, 0, 0], -(c + 0.01))   # x <= c+0.01
    right = m.trim_by_plane([1, 0, 0], c + s)         # x >= c+s
    return left.translate([s, 0, 0]) + right


def narrow_slot(m, x_face, y0, y1, xmin):
    d = (SLOT_OLD - SLOT_NEW) / 2
    lo, hi = SLOT_C - SLOT_OLD / 2, SLOT_C + SLOT_OLD / 2
    reg = lambda z0, z1: box(xmin - 1, x_face + 0.25, y0, y1, z0, z1)
    m = m + (m ^ reg(lo - 0.3, lo)).translate([0, 0, d])
    m = m + (m ^ reg(hi, hi + 0.3)).translate([0, 0, -d])
    return m


def main():
    os.makedirs(DST, exist_ok=True)
    for n in ('BaseArm', 'MidArm', 'GripperArm'):
        m = load(os.path.join(SRC, n + '_SG90.stl'))
        b = m.bounding_box(); xmin, y0 = b[0], b[1]
        f = leg_faces(m, y0)
        gap = f[2] - f[1]
        s = round(gap - GAP_NEW[n], 3)
        sl0 = slot(m, xmin)
        # la ranura está entre las orejitas, junto a la cara exterior de la pata del horn
        t = tomesh(m)
        ys = [y for y in np.linspace(t.bounds[0, 1], t.bounds[1, 1], 800)
              if len(t.ray.intersects_location([[xmin + 1.0, y, -5]], [[0, 0, 1]])[0]) == 4]
        m = narrow_slot(m, f[0], min(ys) - 1.5, max(ys) + 1.5, xmin)
        m = shrink(m, *UNIFORM[n], s)
        b2 = m.bounding_box()
        m = m.translate([-(b2[0] + b2[3]) / 2, 0, 0])   # recentrar en X como los originales
        f2 = leg_faces(m, y0)
        print(f'{n}: separación interior {gap:.2f} -> {f2[2]-f2[1]:.2f} | ranura {sl0:.2f} -> {slot(m, m.bounding_box()[0]):.2f}'
              f' | genus {m.genus()} | vol {m.volume():.1f} | status {m.status()}')
        tomesh(m).export(os.path.join(DST, n + '_SG90.stl'))


if __name__ == '__main__':
    main()
