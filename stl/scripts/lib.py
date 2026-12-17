import numpy as np, trimesh, manifold3d as mf
M = mf.Manifold
STL = 'dl/g/assembly/stl/'
FN = 96  # circle segments


def load(name):
    t = trimesh.load(STL + name + '.STL')
    m = M(mf.Mesh(vert_properties=np.asarray(t.vertices, np.float32),
                  tri_verts=np.asarray(t.faces, np.uint32)))
    assert m.status() == mf.Error.NoError, m.status()
    return m


def tomesh(m):
    mm = m.to_mesh()
    return trimesh.Trimesh(np.asarray(mm.vert_properties)[:, :3], np.asarray(mm.tri_verts), process=False)


def save(m, path):
    tomesh(m).export(path)


def box(x0, x1, y0, y1, z0, z1):
    return M.cube([x1 - x0, y1 - y0, z1 - z0]).translate([x0, y0, z0])


def cyl(axis, c, d, a0, a1, fn=FN):
    """cylinder along axis ('x','y','z'), centre c=(u,v) in the other two axes (in xyz order), from a0 to a1"""
    h = a1 - a0
    k = M.cylinder(h, d / 2, d / 2, fn)  # along z, 0..h
    if axis == 'z':
        return k.translate([c[0], c[1], a0])
    if axis == 'x':  # c = (y,z)
        return k.rotate([0, 90, 0]).translate([a0, c[0], c[1]])
    if axis == 'y':  # c = (x,z)
        return k.rotate([-90, 0, 0]).translate([c[0], a0, c[1]])


def stretch_x(m, c, d):
    """insert d mm at plane x=c: everything at x<c moves by -d, gap filled by extruded section"""
    r = m.rotate([0, -90, 0])  # (x,y,z)->(-z?,..) ; check with bounds
    # find mapping numerically: point (1,0,0)
    p = M.cube([0.001, 0.001, 0.001]).translate([1, 0, 0]).rotate([0, -90, 0]).bounding_box()
    # after rotate([0,-90,0]) x -> z (p z ~ 1)
    assert abs(p[2] - 1) < 0.01, p
    cs = r.slice(c)
    fill = M.extrude(cs, d + 0.02).translate([0, 0, c - d - 0.01]).rotate([0, 90, 0])
    left = m.trim_by_plane([-1, 0, 0], -c)   # keep x <= c
    right = m.trim_by_plane([1, 0, 0], c)    # keep x >= c
    return left.translate([-d, 0, 0]) + fill + right


def bounds(m):
    b = m.bounding_box()
    return np.round(b, 3)
