from lib import *
import sg90

# ---- design parameters -------------------------------------------------
HUB_HOLE = 7.6      # horn hub passes through (hub 7.0)
SLOT_W = 6.4        # horn-arm slot between lugs (was 5.0)
PIVOT_HOLE = 10.7   # around Ø10 bosses (was 10.5)
SCREW = 1.8         # pilot for SG90 self-tapping screws (Ø2)
BOSS_EXTRA = 1.5    # extra boss length so a floating leg stays engaged
CLEAR_AXIAL = 1.0   # gap between pivot leg and holder at nominal horn height

# required yoke span (horn seat -> pivot-leg inner face) per joint
#  A: BaseSpin holds servo, BaseArm yoke : ear seat 43.5, floor underside 18.3
#  B: BaseArm frame -> MidArm yoke       : ear plate 18.0, wall outer 39.0
#  C: MidArm frame  -> GripperArm yoke   : ear plate 14.3, wall outer 35.3
def span_req(ear_seat_to_boss_base):
    return sg90.H_ARM - sg90.EAR_Z0 + ear_seat_to_boss_base + CLEAR_AXIAL

SPAN = {'BaseArm': span_req(43.5 - 18.3), 'MidArm': span_req(39.0 - 18.0), 'GripperArm': span_req(35.3 - 14.3)}
CUR = {'BaseArm': 40.5 - 4.0, 'MidArm': 36.8 - 4.0, 'GripperArm': 37.3 - 4.0}
CUT = {'BaseArm': 16.0, 'MidArm': 12.5, 'GripperArm': 12.25}
D = {k: round(SPAN[k] - CUR[k], 2) for k in SPAN}
PIVOT_LEG = {'BaseArm': (40.5, 43.0), 'MidArm': (36.8, 39.3), 'GripperArm': (37.3, 39.8)}
AX = (8.5, 8.0)  # yoke axis (y,z)


def fix_yoke(m, name):
    d = D[name]
    m = stretch_x(m, CUT[name], d)
    seat = 4.0 - d
    # horn hub hole through the horn leg
    m = m - cyl('x', AX, HUB_HOLE, seat - 1, seat + 2.5 + 1)
    # widen the horn-arm slot between the two lugs (lugs live at x<seat, y 15.5..23.5)
    m = m - box(seat - 4 - 1, seat + 0.2, 15.0, 24.5, 8 - SLOT_W / 2, 8 + SLOT_W / 2)
    # pivot hole
    x0, x1 = PIVOT_LEG[name]
    m = m - cyl('x', AX, PIVOT_HOLE, x0 - 1, x1 + 1)
    return m


def screw_hole(m, axis, c, a0, a1, fill_d=None):
    if fill_d:
        m = m + cyl(axis, c, fill_d, a0 + 0.3, a1 - 0.3)
    return m - cyl(axis, c, SCREW, a0, a1)


def base_arm():
    m = load('BaseArm')
    # deepen shallow ear-screw hole (y=44.25): block behind the 3 mm plate
    m = m + box(20.9, 26.0, 40.9, 45.6, 4.5, 11.5)
    m = screw_hole(m, 'x', (44.25, 8), 17.5, 26.0)
    m = screw_hole(m, 'x', (71.75, 8), 17.5, 31.0)
    # longer pivot boss (Ø10 at y63.7 z8, x39..43)
    m = m + cyl('x', (63.70, 8.0), 9.99, 42.5, 43.0 + BOSS_EXTRA)
    return fix_yoke(m, 'BaseArm')


def mid_arm():
    m = load('MidArm')
    m = m + box(17.2, 22.3, 35.9, 40.4, 4.5, 11.5)
    m = screw_hole(m, 'x', (39.25, 8), 13.8, 22.3)
    m = screw_hole(m, 'x', (66.75, 8), 13.8, 27.3)
    m = m + cyl('x', (58.70, 8.0), 9.99, 38.8, 39.3 + BOSS_EXTRA)
    return fix_yoke(m, 'MidArm')


def gripper_arm():
    m = load('GripperArm')
    # servo window 12.5x24 -> 12.9x24.4
    m = m - box(25.84 - 6.45, 25.84 + 6.45, 53 - 12.2, 53 + 12.2, -1, 17)
    # ear screw holes Ø2 -> Ø1.8 (through 16 mm)
    for y in (39.0, 67.0):
        m = m + cyl("z", (25.84, y), 2.6, 0.0, 16.0)
        m = m - cyl("z", (25.84, y), SCREW, -0.5, 16.5)
    # cable notch at both window ends (bottom side; wire leaves the case ~3 mm above its bottom)
    for y0, y1 in ((39.2, 41.0), (65.0, 66.8)):
        m = m - box(25.84 - 2.2, 25.84 + 2.2, y0, y1, -1, 6.0)
    return fix_yoke(m, 'GripperArm')


def base_spin():
    m = load('BaseSpin')
    # longer pivot boss under the floor (Ø10 at x25.43 y12.55, z15.25..18.3)
    m = m + cyl('z', (25.43, 12.55), 9.98, 15.25 - BOSS_EXTRA, 15.6)
    # ear screw holes were Ø1.0; make Ø1.8 at 27.5 spacing, add inner ribs so the hole has wall
    m = m + box(17.6, 19.0, 10.0, 15.1, 33.5, 43.5) + box(43.0, 44.1, 10.0, 15.1, 33.5, 43.5)
    for x in (31.0 - 13.75, 31.0 + 13.75):
        m = screw_hole(m, 'z', (x, 12.55), 33.6, 43.6)
    # cable channel: servo end is only ~0.8 mm from this wall; give the wire room
    # to drop from the case exit (~3 mm above servo bottom) into the existing window
    m = m - box(42.9, 44.6, 8.2, 16.2, 25.0, 33.4)
    return m


def base():
    m = load('Base')
    for x in (28.9, 56.9):
        m = m + cyl('y', (x, 37.5), 2.6, 15.6, 22.55)
        m = m - cyl('y', (x, 37.5), SCREW, 15.0, 23.0)
    return m


def build():
    return {'Base': base(), 'BaseSpin': base_spin(), 'BaseArm': base_arm(), 'MidArm': mid_arm(), 'GripperArm': gripper_arm()}


if __name__ == '__main__':
    print('stretch per yoke:', D)
    parts = build()
    for k, m in parts.items():
        print(k, m.status(), 'genus', m.genus(), 'vol', round(m.volume(), 1), bounds(m).tolist())
