"""Virtual assembly: SG90 in each holder, next yoke on the horn. Reports interference
volumes (mm^3) and the axial gap on the pivot side, for original vs modified parts."""
import sys
from lib import *
import sg90, modify

H_ARM = sg90.H_ARM


def mat(R, t):
    R = np.asarray(R, float)
    return np.c_[R, t].tolist()


# servo-local -> holder frames
HOLD = {
    'BaseSpin': mat(np.eye(3), [25.43, 12.55, 43.5 - sg90.EAR_Z0]),
    # shaft along -x, body toward -y, local y -> +z
    'BaseArm': mat([[0, 0, -1], [-1, 0, 0], [0, 1, 0]], [18.0 + sg90.EAR_Z0, 63.70, 8.0]),
    'MidArm': mat([[0, 0, -1], [-1, 0, 0], [0, 1, 0]], [14.3 + sg90.EAR_Z0, 58.70, 8.0]),
}
JOINT = [('BaseSpin', 'BaseArm'), ('BaseArm', 'MidArm'), ('MidArm', 'GripperArm')]


def yoke_to_servo(theta, seat_x, h_arm=H_ARM):
    c, s = np.cos(np.radians(theta)), np.sin(np.radians(theta))
    R = np.array([[0, c, s], [0, s, -c], [-1, 0, 0]], float)
    # p_servo = R @ (p - [seat_x, 8.5, 8]) + [0,0,h_arm]
    t = -R @ np.array([seat_x, 8.5, 8.0]) + np.array([0, 0, h_arm])
    return mat(R, t)


def compose(A, B):  # A∘B
    A4 = np.vstack([np.asarray(A), [0, 0, 0, 1]]); B4 = np.vstack([np.asarray(B), [0, 0, 0, 1]])
    return (A4 @ B4)[:3].tolist()


def run(parts, seats, label, h_arm=H_ARM, thetas=None):
    print(f'===== {label}  (horn-arm underside {h_arm:.1f} mm above servo bottom)')
    servo = sg90.servo_body(cable=False)
    for holder, yk in JOINT:
        Th = HOLD[holder]
        H = parts[holder]
        sv = servo.transform(Th)
        i_hs = (H ^ sv).volume()
        best = None
        rng = []
        for th in (thetas or [90]):
            Ty = compose(Th, yoke_to_servo(th, seats[yk], h_arm))
            Y = parts[yk].transform(Ty)
            hn = sg90.horn(th).translate([0, 0, h_arm - H_ARM]).transform(Th)
            i_yh = (Y ^ hn).volume(); i_ys = (Y ^ sv).volume(); i_yH = (Y ^ H).volume()
            rng.append((th, round(i_yH, 2), round(i_ys, 2), round(i_yh, 2)))
        print(f'{holder:9s}+servo interference {i_hs:7.2f} | {yk}:')
        for th, a, b, c in rng:
            print(f'    theta {th:5.0f}: yoke∩holder {a:8.2f}  yoke∩servo {b:7.2f}  yoke∩horn {c:7.2f}')


def gap_scan(parts, seats, label, th=90):
    """move yoke along axis away from horn until no contact with holder -> required stretch"""
    servo = sg90.servo_body(cable=False)
    for holder, yk in JOINT:
        Th = HOLD[holder]
        H = parts[holder] + servo.transform(Th)
        # translating the yoke's pivot leg only: approximate by moving the whole yoke outward is wrong,
        # so measure contact of the pivot-leg region only (x > 30 in yoke frame)
        Ylocal = parts[yk].trim_by_plane([1, 0, 0], 30.0).trim_by_plane([0, -1, 0], -30.0)
        res = None
        for dz in np.arange(-4, 4.01, 0.1):
            Ty = compose(Th, yoke_to_servo(th, seats[yk] - dz, H_ARM))  # shift pivot leg by +dz outward
            v = (Ylocal.transform(Ty) ^ H).volume()
            if v < 1e-3:
                res = dz; break
        print(f'{label}: {yk} pivot leg is clear of {holder} when shifted {res:+.1f} mm (negative = gap available)')


if __name__ == '__main__':
    orig = {k: load(k) for k in ['BaseSpin', 'BaseArm', 'MidArm', 'GripperArm']}
    mod = modify.build()
    seat_o = {k: 4.0 for k in modify.D}
    seat_m = {k: 4.0 - modify.D[k] for k in modify.D}
    gap_scan(orig, seat_o, 'ORIGINAL')
    gap_scan(mod, seat_m, 'MODIFIED')
    th = [0, 30, 60, 90, 120, 150, 180] if 'sweep' in sys.argv else [90]
    run(orig, seat_o, 'ORIGINAL', thetas=th)
    run(mod, seat_m, 'MODIFIED', thetas=th)
