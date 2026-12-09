# Builds the FreeCAD model of the arm. Run with FreeCAD (GUI for colours) or freecadcmd.
import json, os
import FreeCAD as App, Mesh, Part

D = os.environ.get('FC_DIR', os.path.abspath('fc')) + '/'   # carpeta con las STL y frames.json de fcprep.py
OUT = os.environ.get('FC_OUT', D + 'Brazo_SG90.FCStd')
F = json.load(open(D + 'frames.json'))


def plc(T):
    m = App.Matrix(*[v for row in T for v in row])
    return App.Placement(m)


doc = App.newDocument('Brazo_SG90')

# ---------------- spreadsheet ----------------
ss = doc.addObject('Spreadsheet::Sheet', 'Angulos')
rows = [
    ('A1', 'Articulacion'), ('B1', 'q (grados, 0 = postura de calibracion)'), ('C1', 'Rango permitido'),
    ('A2', 'q0 Base (giro)'), ('A3', 'q1 Hombro (servo en BaseSpin)'), ('A4', 'q2 Codo (servo en BaseArm)'), ('A5', 'q3 Muneca (servo en MidArm)'),
    ('C2', '-90 a +90'), ('C3', '-90 a +90'), ('C4', '-90 a +90'), ('C5', '-90 a +90'),
    ('A7', 'Positivo = brazo se inclina hacia adelante (+X). q0 positivo = gira a la izquierda (antihorario visto desde arriba)'),
    ('A9', 'Constantes (mm)'), ('A10', 'A0 hombro adelante del eje base'), ('A11', 'H0 altura eje hombro'),
    ('A12', 'L1 hombro-codo'), ('A13', 'L2 codo-muneca'), ('A14', 'L3 muneca-punta'), ('A15', 'D desplazamiento lateral punta'),
    ('B10', '5.57'), ('B11', '49.95'), ('B12', '55.2'), ('B13', '50.2'), ('B14', '89.1'), ('B15', '-3.4'),
    ('A17', 'Punta calculada (mm)'), ('A18', 'r (alcance radial)'), ('A19', 'puntaX'), ('A20', 'puntaY'), ('A21', 'puntaZ'),
]
for c, v in rows:
    ss.set(c, v)
for c, a in [('B2', 'base'), ('B3', 'hombro'), ('B4', 'codo'), ('B5', 'muneca'), ('B10', 'offA'), ('B11', 'altH'), ('B12', 'lon1'),
             ('B13', 'lon2'), ('B14', 'lon3'), ('B15', 'dlat'), ('B18', 'alcance'), ('B19', 'puntaX'), ('B20', 'puntaY'), ('B21', 'puntaZ')]:
    ss.setAlias(c, a)
for c in ('B2', 'B3', 'B4', 'B5'):
    ss.set(c, '0')
ss.set('B18', '=offA + lon1*sin(hombro) + lon2*sin(hombro+codo) + lon3*sin(hombro+codo+muneca)')
ss.set('B19', '=alcance*cos(base) - dlat*sin(base)')
ss.set('B20', '=alcance*sin(base) + dlat*cos(base)')
ss.set('B21', '=altH + lon1*cos(hombro) + lon2*cos(hombro+codo) + lon3*cos(hombro+codo+muneca)')

# ---------------- geometry ----------------
meshes = {}


def mesh(name, file, parent, T=None, color=None):
    o = doc.addObject('Mesh::Feature', name)
    o.Mesh = Mesh.Mesh(D + file)
    if T is not None:
        o.Placement = plc(T)
    parent.addObject(o)
    meshes[name] = (o, color)
    return o


def joint(name, parent, T, alias):
    frame = doc.addObject('App::Part', name)        # fixed frame on the servo shaft (z = shaft)
    frame.Placement = plc(T)
    parent.addObject(frame)
    rot = doc.addObject('App::Part', name + '_giro')  # rotates with the servo
    rot.setExpression('.Placement.Rotation.Angle', 'Angulos.%s * 1 deg' % alias)
    frame.addObject(rot)
    return rot


BLACK, BLUE, WHITE, RED = (0.18, 0.18, 0.18), (0.15, 0.3, 0.9), (0.95, 0.95, 0.95), (0.9, 0.1, 0.1)
robot = doc.addObject('App::Part', 'Robot')
mesh('Base', 'Base.stl', robot, F['T_world_Base'], BLACK)
mesh('Servo0_base', 'SG90.stl', robot, F['T_world_S0'], BLUE)

j0 = joint('J0_Base', robot, F['T_world_S0'], 'base')
mesh('Horn0', 'horn0.stl', j0, None, WHITE)
mesh('BaseSpin', 'BaseSpin.stl', j0, F['T_S0_BS'], BLACK)
T = [[sum(F['T_S0_BS'][i][k] * F['T_BS_S1'][k][j] for k in range(4)) for j in range(4)] for i in range(4)]
mesh('Servo1_hombro', 'SG90.stl', j0, T, BLUE)

j1 = joint('J1_Hombro', j0, T, 'hombro')
mesh('Horn1', 'hornA.stl', j1, None, WHITE)
mesh('BaseArm', 'BaseArm.stl', j1, F['T_S1_BA'], BLACK)


def mul(A, B):
    return [[sum(A[i][k] * B[k][j] for k in range(4)) for j in range(4)] for i in range(4)]


T2 = mul(F['T_S1_BA'], F['T_BA_S2'])
mesh('Servo2_codo', 'SG90.stl', j1, T2, BLUE)
j2 = joint('J2_Codo', j1, T2, 'codo')
mesh('Horn2', 'hornB.stl', j2, None, WHITE)
mesh('MidArm', 'MidArm.stl', j2, F['T_S2_MA'], BLACK)

T3 = mul(F['T_S2_MA'], F['T_MA_S3'])
mesh('Servo3_muneca', 'SG90.stl', j2, T3, BLUE)
j3 = joint('J3_Muneca', j2, T3, 'muneca')
mesh('Horn3', 'hornC.stl', j3, None, WHITE)
mesh('GripperArm', 'GripperArm.stl', j3, F['T_S3_GA'], BLACK)
tip = doc.addObject('Part::Sphere', 'Punta')
tip.Radius = 2.5
t = F['tip_local']
TG = F['T_S3_GA']
tip.Placement = App.Placement(App.Vector(*[sum(TG[i][k] * (t + [1])[k] for k in range(4)) for i in range(3)]), App.Rotation())
j3.addObject(tip)
meshes['Punta'] = (tip, RED)

mesa = doc.addObject('Part::Box', 'Mesa')
mesa.Length, mesa.Width, mesa.Height = 400, 400, 2
mesa.Placement = App.Placement(App.Vector(-150, -200, -2), App.Rotation())
meshes['Mesa'] = (mesa, (0.85, 0.75, 0.6))

doc.recompute()

if App.GuiUp:
    import FreeCADGui as Gui
    for o, c in meshes.values():
        if c:
            o.ViewObject.ShapeColor = c
    Gui.activeDocument().activeView().viewIsometric()
    Gui.SendMsgToActiveView('ViewFit')

doc.saveAs(OUT)

# self-test: global position of the tip for the current angles
gp = tip.getGlobalPlacement().Base
open(D + 'fc_selftest.txt', 'w').write('%.3f %.3f %.3f | sheet %s %s %s\n' % (gp.x, gp.y, gp.z, ss.puntaX, ss.puntaY, ss.puntaZ))
if App.GuiUp:
    Gui.getMainWindow().close()
