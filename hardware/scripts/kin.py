"""Kinematic chain of the arm in world frame (table plane z=0, base axis = world Z)."""
import numpy as np
from lib import *
import sg90, modify
from check import HOLD, yoke_to_servo

def H(m34):
    return np.vstack([np.asarray(m34, float), [0, 0, 0, 1]])
def Rz(q):
    c, s = np.cos(np.radians(q)), np.sin(np.radians(q)); T = np.eye(4); T[:2, :2] = [[c, -s], [s, c]]; return T
def m34(T): return T[:3].tolist()

# Base part -> world : Base x->X, Base y->Z (up), Base z->-Y ; base axis (37.4, *, 37.5), table at y=1.28
T_world_Base = np.array([[1, 0, 0, -37.4], [0, 0, -1, 37.5], [0, 1, 0, -1.28], [0, 0, 0, 1.]])
# base servo local -> Base part (shaft +y, ears seat y=22.58, body +x)
T_Base_S0 = H([[1, 0, 0, 42.9 - sg90.A_OFF], [0, 0, 1, 22.58 - sg90.EAR_Z0], [0, -1, 0, 37.5]])
HORN_TOP = sg90.H_ARM + sg90.ARM_T  # 32.0
# BaseSpin -> base-servo local, chosen so that BaseSpin -x points to world +X at q0=0
#   BaseSpin y -> servo z (up); BaseSpin x -> servo -x ; BaseSpin z -> servo +y  (det check below)
R = np.array([[-1, 0, 0], [0, 0, 1], [0, 1, 0]], float)
assert abs(np.linalg.det(R) - 1) < 1e-9
T_S0_BS = np.eye(4); T_S0_BS[:3, :3] = R; T_S0_BS[:3, 3] = -R @ np.array([31.0, 0, 31.0]) + [0, 0, HORN_TOP]

HOME = {'A': 90.0, 'B': 180.0, 'C': 180.0}   # yoke theta at home pose (A: upper arm vertical, B/C straight)
SEAT = {k: 4.0 - modify.D[k] for k in modify.D}

def frames(q):
    """q = [q0,q1,q2,q3] degrees, rotation about each servo shaft (+z servo local) from home.
    returns dict of 4x4 transforms part->world, servo->world"""
    F = {}
    F['Base'] = T_world_Base
    F['S0'] = T_world_Base @ T_Base_S0
    F['BaseSpin'] = F['S0'] @ Rz(q[0]) @ T_S0_BS
    F['S1'] = F['BaseSpin'] @ H(HOLD['BaseSpin'])
    F['BaseArm'] = F['S1'] @ Rz(q[1]) @ H(yoke_to_servo(HOME['A'], SEAT['BaseArm']))
    F['S2'] = F['BaseArm'] @ H(HOLD['BaseArm'])
    F['MidArm'] = F['S2'] @ Rz(q[2]) @ H(yoke_to_servo(HOME['B'], SEAT['MidArm']))
    F['S3'] = F['MidArm'] @ H(HOLD['MidArm'])
    F['GripperArm'] = F['S3'] @ Rz(q[3]) @ H(yoke_to_servo(HOME['C'], SEAT['GripperArm']))
    return F

TIP_LOCAL = np.array([28.0, 97.6, 8.0, 1])  # end of the GripperArm hook, on the link mid-plane (z=8)

def tip(q):
    return (frames(q)['GripperArm'] @ TIP_LOCAL)[:3]

def axes(q):
    F = frames(q); out = {}
    for k in ['S0', 'S1', 'S2', 'S3']:
        out[k] = (F[k][:3, 3], F[k][:3, 2])  # point on shaft (servo bottom) & shaft direction
    return out

if __name__ == '__main__':
    q = [0, 0, 0, 0]
    np.set_printoptions(precision=2, suppress=True)
    for k, (p, d) in axes(q).items(): print(k, 'point', p, 'dir', d)
    print('tip home', tip(q))
    for i in range(4):
        dq = [0, 0, 0, 0]; dq[i] = 10
        print('q%d +10 -> tip' % i, tip(dq) - tip(q))
