"""SG90 (TowerPro, blue) reference model + single-arm horn.
Servo local frame: output shaft axis = +Z through origin, servo bottom at z=0,
body extends toward +X (shaft is near the -X end), width along Y.
Sources: TowerPro official drawing (A=30.3 spline top, B=22.7 body length,
C=27 top of gear boss, D=12.2 width, E=32.3 ear span), old TowerPro datasheet
(ear underside 16 / 15.9), Aranacorp servo table (hb=15.9, h=22.7, a=5.4,
horn R1=15.5, H=5, t=2, hub R2=3.5)."""
from lib import *

L, W, H_CASE = 22.7, 12.2, 22.7
A_OFF = 5.5            # shaft offset from body centre (along X)
EAR_SPAN, EAR_Z0, EAR_T = 32.3, 15.9, 2.5
HOLE_SPACING = 27.5
TOWER_D, TOWER_TOP = 11.8, 27.0
SPLINE_D, SPLINE_TOP = 4.8, 30.3
HUB_D, HUB_H_BELOW_ARM, ARM_T, ARM_R1, ARM_TIP_W, ARM_ROOT_W = 7.0, 3.0, 2.0, 15.5, 4.0, 6.0
H_ARM = TOWER_TOP + HUB_H_BELOW_ARM   # 30.0 = horn-arm underside above servo bottom


def servo_body(cable=True):
    cx = A_OFF
    b = box(cx - L / 2, cx + L / 2, -W / 2, W / 2, 0, H_CASE)
    ears = box(cx - EAR_SPAN / 2, cx + EAR_SPAN / 2, -W / 2, W / 2, EAR_Z0, EAR_Z0 + EAR_T)
    for sx in (-1, 1):
        hx = cx + sx * HOLE_SPACING / 2
        ears = ears - cyl('z', (hx, 0), 2.0, EAR_Z0 - 1, EAR_Z0 + EAR_T + 1)
        ears = ears - box(min(hx, hx + sx * 5), max(hx, hx + sx * 5), -0.5, 0.5, EAR_Z0 - 1, EAR_Z0 + EAR_T + 1)
    tower = cyl('z', (0, 0), TOWER_D, H_CASE - 0.1, TOWER_TOP) + cyl('z', (5.5, 0), 5.5, H_CASE - 0.1, TOWER_TOP - 1)
    spline = cyl('z', (0, 0), SPLINE_D, TOWER_TOP - 0.1, SPLINE_TOP)
    s = b + ears + tower + spline
    if cable:  # wire exit at the far end (opposite the shaft), near the bottom
        s = s + box(cx + L / 2 - 0.1, cx + L / 2 + 1.5, -2.0, 2.0, 2.0, 5.0)
    return s


def horn(angle_deg=0.0):
    """single-arm horn, arm pointing along +X rotated by angle about Z"""
    hub = cyl('z', (0, 0), HUB_D, H_ARM - HUB_H_BELOW_ARM, H_ARM + ARM_T)
    root = cyl('z', (0, 0), ARM_ROOT_W, H_ARM, H_ARM + ARM_T)
    tip = cyl('z', (ARM_R1 - ARM_TIP_W / 2, 0), ARM_TIP_W, H_ARM, H_ARM + ARM_T)
    arm = M.batch_hull([root, tip])
    return (hub + arm).rotate([0, 0, angle_deg])


if __name__ == '__main__':
    s = servo_body() + horn(0)
    save(s, 'ref_SG90_con_horn.stl')
    print(bounds(s))
